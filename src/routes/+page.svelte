<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import StatsCard from '$lib/components/StatsCard.svelte';
	import { addToast } from '$lib/components/Toast.svelte';

	let { data } = $props();
	let syncing = $state(false);

	const currentProject = $derived(page.url.searchParams.get('project') ?? '');
	const currentLanguage = $derived(page.url.searchParams.get('language') ?? '');
	const projectName = $derived(data.projects.find((p: { id: string }) => p.id === currentProject)?.name ?? 'All Projects');

	async function syncToPhrase() {
		if (!currentProject || !currentLanguage) {
			addToast('Select a project and language first', 'error');
			return;
		}
		syncing = true;
		try {
			const res = await fetch('/api/sync', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ project: currentProject, language: currentLanguage })
			});
			const result = (await res.json()) as { synced: number; skipped: number; errors: { key: string; error: string }[]; aborted?: boolean };
			if (!res.ok && res.status !== 207 && res.status !== 503) {
				addToast((result as unknown as { message?: string }).message || 'Sync failed', 'error');
				return;
			}
			if (result.aborted) {
				addToast(`Sync aborted after repeated failures. ${result.synced} synced before abort.`, 'error');
			} else if (result.errors.length > 0) {
				addToast(`Synced ${result.synced} translations. ${result.skipped} skipped, ${result.errors.length} errors.`, 'info');
			} else {
				addToast(`Synced ${result.synced} translations successfully.`, 'success');
			}
			await invalidateAll();
		} catch {
			addToast('Sync failed — check settings', 'error');
		} finally {
			syncing = false;
		}
	}

	const progress = $derived(
		data.stats.total > 0
			? Math.round(((data.stats.accepted + data.stats.declined) / data.stats.total) * 100)
			: 0
	);

	const unsyncedCount = $derived(data.stats.accepted - data.stats.synced);
</script>

<svelte:head>
	<title>Dashboard — Phrase Corrector</title>
</svelte:head>

<div class="space-y-8">
	<!-- Header -->
	<div>
		<h1 class="text-3xl font-bold text-on-surface tracking-tight">Phrase Corrector</h1>
		<p class="text-on-surface-variant mt-1">
			{#if currentProject && currentLanguage}
				{projectName} — {currentLanguage.toUpperCase()} translation review
			{:else}
				Translation review & sync
			{/if}
		</p>
	</div>

	{#if !data.hasData}
		<!-- Empty state -->
		<div class="bg-surface-container-low rounded-[var(--radius-lg)] shadow-[var(--shadow-elevation-1)] p-12 text-center">
			<div class="w-16 h-16 mx-auto mb-4 rounded-[var(--radius-xl)] bg-primary-container flex items-center justify-center">
				<svg class="w-8 h-8 text-on-primary-container" viewBox="0 0 24 24" fill="currentColor">
					<path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm4 18H6V4h7v5h5v11z" />
				</svg>
			</div>
			<h2 class="text-xl font-semibold text-on-surface mb-2">No suggestions loaded</h2>
			<p class="text-on-surface-variant mb-6 max-w-md mx-auto">
				Go to <a href="/settings" class="text-primary font-medium">Settings</a> to add a project and import translation suggestions.
			</p>
		</div>
	{:else}
		<!-- Stats grid -->
		<div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
			<StatsCard label="Total" value={data.stats.total} color="secondary" />
			<StatsCard label="Pending" value={data.stats.pending} href="/review?{new URLSearchParams({ project: currentProject, language: currentLanguage, status: 'pending' }).toString()}" color="warning" />
			<StatsCard label="Accepted" value={data.stats.accepted} href="/review?{new URLSearchParams({ project: currentProject, language: currentLanguage, status: 'accepted' }).toString()}" color="success" />
			<StatsCard label="Declined" value={data.stats.declined} href="/review?{new URLSearchParams({ project: currentProject, language: currentLanguage, status: 'declined' }).toString()}" color="error" />
		</div>

		<!-- Progress bar -->
		<div class="bg-surface-container-low rounded-[var(--radius-lg)] shadow-[var(--shadow-elevation-1)] p-5">
			<div class="flex items-center justify-between mb-3">
				<span class="text-sm font-medium text-on-surface">Review Progress</span>
				<span class="text-sm font-bold text-primary tabular-nums">{progress}%</span>
			</div>
			<div class="h-2 bg-surface-container-highest rounded-full overflow-hidden">
				<div
					class="h-full bg-primary rounded-full transition-all duration-500"
					style="width: {progress}%"
				></div>
			</div>
			<div class="flex items-center gap-4 mt-3 text-xs text-on-surface-variant">
				<span class="flex items-center gap-1.5">
					<span class="w-2 h-2 rounded-full bg-success"></span>
					{data.stats.accepted} accepted
				</span>
				<span class="flex items-center gap-1.5">
					<span class="w-2 h-2 rounded-full bg-error"></span>
					{data.stats.declined} declined
				</span>
				<span class="flex items-center gap-1.5">
					<span class="w-2 h-2 rounded-full bg-outline-variant"></span>
					{data.stats.pending} remaining
				</span>
			</div>
		</div>

		<!-- Sync status -->
		<div class="bg-surface-container-low rounded-[var(--radius-lg)] shadow-[var(--shadow-elevation-1)] p-5 flex items-center gap-4">
			<div class="w-12 h-12 rounded-[var(--radius-md)] bg-info-container/40 flex items-center justify-center flex-shrink-0">
				<svg class="w-6 h-6 text-info" viewBox="0 0 24 24" fill="currentColor">
					<path d="M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z" />
				</svg>
			</div>
			<div class="flex-1">
				<p class="text-sm font-medium text-on-surface">
					{data.stats.synced} of {data.stats.accepted} accepted translations synced to Phrase
				</p>
				{#if unsyncedCount > 0}
					<p class="text-xs text-on-surface-variant mt-0.5">{unsyncedCount} translation(s) ready to sync</p>
				{/if}
			</div>
			{#if unsyncedCount > 0}
				<button
					onclick={syncToPhrase}
					disabled={syncing}
					class="px-5 py-2.5 rounded-[var(--radius-full)] bg-primary text-on-primary text-sm font-medium shadow-[var(--shadow-elevation-1)] hover:shadow-[var(--shadow-elevation-2)] hover:bg-primary-hover active:scale-[0.98] transition-all disabled:opacity-50 flex-shrink-0"
				>
					{syncing ? 'Syncing...' : 'Sync to Phrase'}
				</button>
			{/if}
		</div>

		<!-- Quick actions -->
		<div class="flex gap-3">
			<a
				href="/review?{new URLSearchParams({ project: currentProject, language: currentLanguage }).toString()}"
				class="inline-flex items-center gap-2 px-5 py-2.5 rounded-[var(--radius-full)] bg-primary text-on-primary text-sm font-medium shadow-[var(--shadow-elevation-1)] hover:shadow-[var(--shadow-elevation-2)] hover:bg-primary-hover transition-all"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
					<path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm-1 7V3.5L18.5 9H13z" />
				</svg>
				Start Reviewing
			</a>
			<a
				href="/settings"
				class="inline-flex items-center gap-2 px-5 py-2.5 rounded-[var(--radius-full)] text-primary text-sm font-medium hover:bg-primary/8 transition-colors"
			>
				Configure Phrase
			</a>
		</div>
	{/if}
</div>
