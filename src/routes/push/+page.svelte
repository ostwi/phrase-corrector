<script lang="ts">
	import { page } from '$app/state';
	import { addToast } from '$lib/components/Toast.svelte';
	import type {
		KeyRowData,
		PhraseKeySearchResult,
		ProjectWithLocales,
		PushSource,
		Suggestion,
		SyncResult
	} from '$lib/types.js';

	let { data } = $props();

	const SOURCES: { value: PushSource; label: string; hint: string }[] = [
		{ value: 'final_target', label: 'Final (edited)', hint: 'final_target, falls back to suggested if missing' },
		{ value: 'suggested_target', label: 'Suggested', hint: 'LLM suggestion' },
		{ value: 'current_target', label: 'Current', hint: 'value imported from Phrase snapshot' },
		{ value: 'en', label: 'English', hint: 'source English string' }
	];

	const projects = $derived((page.data.projects ?? []) as ProjectWithLocales[]);
	const currentProjectId = $derived(
		page.url.searchParams.get('project') ?? projects[0]?.id ?? ''
	);
	const currentProject = $derived(projects.find((p) => p.id === currentProjectId));
	const configuredLocales = $derived(
		currentProject?.locales.filter((l) => l.phrase_locale_id) ?? []
	);
	const allProjectLocales = $derived(currentProject?.locales ?? []);

	let searchMode = $state<'local' | 'phrase'>('local');
	let query = $state('');
	let searching = $state(false);
	let searchError = $state<string | null>(null);
	let keys = $state<{ id: string; name: string }[]>([]);
	let rows = $state<Record<string, KeyRowData | { loading: true } | { error: string }>>({});
	let selection = $state<Set<string>>(new Set());
	let source = $state<PushSource>('final_target');
	let pushing = $state(false);

	let debounceTimer: ReturnType<typeof setTimeout> | null = null;

	function runSearch() {
		if (debounceTimer) clearTimeout(debounceTimer);
		debounceTimer = setTimeout(doSearch, 300);
	}

	async function doSearch() {
		const q = query.trim();
		if (!currentProjectId || !q) {
			keys = [];
			searchError = null;
			return;
		}
		searching = true;
		searchError = null;
		try {
			const url = `/api/phrase/keys?project_id=${encodeURIComponent(currentProjectId)}&q=${encodeURIComponent(q)}&source=${searchMode}`;
			const res = await fetch(url);
			if (!res.ok) throw new Error(await res.text());
			const payload = (await res.json()) as PhraseKeySearchResult;
			keys = payload.keys;
			rows = {};
			selection = new Set();
			if (keys.length === 0) {
				searchError = 'No matches.';
			}
		} catch (err) {
			searchError = err instanceof Error ? err.message : 'Search failed';
			keys = [];
		} finally {
			searching = false;
		}
	}

	async function loadRow(keyName: string) {
		if (rows[keyName] && !('error' in rows[keyName])) return;
		rows[keyName] = { loading: true };
		try {
			const url = `/api/push/row-data?project_id=${encodeURIComponent(currentProjectId)}&key=${encodeURIComponent(keyName)}`;
			const res = await fetch(url);
			if (!res.ok) throw new Error(await res.text());
			const data = (await res.json()) as KeyRowData;
			rows[keyName] = data;
		} catch (err) {
			rows[keyName] = { error: err instanceof Error ? err.message : 'Failed to load' };
		}
	}

	$effect(() => {
		for (const key of keys) {
			if (!rows[key.name]) {
				loadRow(key.name);
			}
		}
	});

	function cellId(language: string, keyName: string) {
		return `${language}|${keyName}`;
	}

	function toggleCell(language: string, keyName: string, checked: boolean) {
		const id = cellId(language, keyName);
		const next = new Set(selection);
		if (checked) next.add(id);
		else next.delete(id);
		selection = next;
	}

	function clearSelection() {
		selection = new Set();
	}

	function previewValue(suggestion: Suggestion | null, src: PushSource): string | null {
		if (!suggestion) return null;
		if (src === 'final_target') return suggestion.final_target;
		return suggestion[src];
	}

	function selectableInRow(row: KeyRowData): number {
		let n = 0;
		for (const locale of configuredLocales) {
			const s = row.local[locale.language];
			if (s && previewValue(s, source) !== null && previewValue(s, source) !== '') n++;
		}
		return n;
	}

	function selectAllInRow(row: KeyRowData) {
		const next = new Set(selection);
		for (const locale of configuredLocales) {
			const s = row.local[locale.language];
			if (s && previewValue(s, source)) next.add(cellId(locale.language, row.key));
		}
		selection = next;
	}

	function deselectRow(row: KeyRowData) {
		const next = new Set(selection);
		for (const locale of configuredLocales) {
			next.delete(cellId(locale.language, row.key));
		}
		selection = next;
	}

	async function doPush() {
		if (selection.size === 0) return;
		const items: { language: string; key: string }[] = [];
		for (const id of selection) {
			const [language, ...rest] = id.split('|');
			items.push({ language, key: rest.join('|') });
		}

		pushing = true;
		try {
			const res = await fetch('/api/push', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ project: currentProjectId, source, items })
			});

			const result = (await res.json()) as SyncResult;

			if (result.aborted) {
				addToast(`Push aborted: ${result.synced} synced, ${result.errors.length} errors`, 'error');
			} else if (result.errors.length > 0) {
				addToast(`${result.synced} pushed, ${result.skipped} skipped`, 'info');
			} else {
				addToast(`Pushed ${result.synced} translations to Phrase`, 'success');
			}

			for (const id of selection) {
				const [language, ...rest] = id.split('|');
				const key = rest.join('|');
				if (rows[key] && !('loading' in rows[key]) && !('error' in rows[key])) {
					loadRow(key);
				}
				void language;
			}

			selection = new Set();
		} catch (err) {
			addToast(err instanceof Error ? err.message : 'Push failed', 'error');
		} finally {
			pushing = false;
		}
	}
</script>

<svelte:head>
	<title>Push to Phrase</title>
</svelte:head>

<div class="space-y-6">
	<div class="flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-semibold text-on-surface">Push to Phrase</h1>
			<p class="text-sm text-on-surface-variant mt-1">
				Search a key, pick locale cells, push local values to Phrase.
			</p>
		</div>
	</div>

	{#if !data.hasApiToken}
		<div class="px-4 py-3 bg-warning-container/40 rounded-[var(--radius-md)] text-sm text-on-warning-container">
			Phrase API token is not configured.
			<a href="/settings" class="font-medium underline">Go to Settings</a> to add one.
		</div>
	{:else if !currentProject}
		<div class="px-4 py-3 bg-warning-container/40 rounded-[var(--radius-md)] text-sm text-on-warning-container">
			No project selected. Pick one at the top of the page.
		</div>
	{:else if !currentProject.phrase_project_id}
		<div class="px-4 py-3 bg-warning-container/40 rounded-[var(--radius-md)] text-sm text-on-warning-container">
			Project "{currentProject.name}" has no Phrase project mapped.
			<a href="/settings" class="font-medium underline">Configure in Settings</a>.
		</div>
	{:else if configuredLocales.length === 0}
		<div class="px-4 py-3 bg-warning-container/40 rounded-[var(--radius-md)] text-sm text-on-warning-container">
			No locales with Phrase locale IDs configured for this project.
			<a href="/settings" class="font-medium underline">Configure in Settings</a>.
		</div>
	{:else}
		<div class="bg-surface-container-low rounded-[var(--radius-lg)] shadow-[var(--shadow-elevation-1)] p-4 flex flex-wrap items-center gap-3">
			<div class="inline-flex rounded-[var(--radius-full)] bg-surface-container p-1">
				<button
					class="px-4 py-1.5 text-sm rounded-[var(--radius-full)] transition-colors {searchMode === 'local' ? 'bg-primary text-on-primary' : 'text-on-surface-variant hover:text-on-surface'}"
					onclick={() => {
						searchMode = 'local';
						runSearch();
					}}
				>
					Local keys
				</button>
				<button
					class="px-4 py-1.5 text-sm rounded-[var(--radius-full)] transition-colors {searchMode === 'phrase' ? 'bg-primary text-on-primary' : 'text-on-surface-variant hover:text-on-surface'}"
					onclick={() => {
						searchMode = 'phrase';
						runSearch();
					}}
				>
					Phrase (live)
				</button>
			</div>

			<div class="flex-1 min-w-[240px]">
				<input
					type="text"
					placeholder={searchMode === 'local'
						? 'Search local keys…'
						: 'Search Phrase keys (wildcard)…'}
					bind:value={query}
					oninput={runSearch}
					class="w-full px-4 py-2 rounded-[var(--radius-full)] bg-surface-container border border-outline-variant/40 focus:border-primary focus:outline-none text-sm"
				/>
			</div>

			<div class="flex items-center gap-2">
				<span class="text-xs text-on-surface-variant">Source:</span>
				<select
					bind:value={source}
					class="bg-surface-container rounded-[var(--radius-full)] border border-outline-variant/40 px-3 py-1.5 text-sm outline-none"
				>
					{#each SOURCES as opt}
						<option value={opt.value}>{opt.label}</option>
					{/each}
				</select>
			</div>
		</div>

		{#if selection.size > 0}
			<div class="sticky top-0 z-30 -mx-8 px-8 py-3 bg-primary-container/90 backdrop-blur-md border-b border-primary/10 flex items-center gap-4">
				<span class="text-sm font-medium text-on-primary-container">
					{selection.size} cell{selection.size === 1 ? '' : 's'} selected
				</span>
				<div class="flex-1"></div>
				<button
					onclick={clearSelection}
					disabled={pushing}
					class="px-4 py-2 rounded-[var(--radius-full)] text-sm font-medium text-on-primary-container hover:bg-on-primary-container/10 transition-colors disabled:opacity-50"
				>
					Clear
				</button>
				<button
					onclick={doPush}
					disabled={pushing}
					class="px-4 py-2 rounded-[var(--radius-full)] text-sm font-medium bg-primary text-on-primary hover:shadow-[var(--shadow-elevation-1)] transition-all disabled:opacity-50"
				>
					{pushing ? 'Pushing…' : `Push ${selection.size} to Phrase`}
				</button>
			</div>
		{/if}

		<div class="space-y-3">
			{#if searching && keys.length === 0}
				<div class="text-sm text-on-surface-variant">Searching…</div>
			{:else if searchError && keys.length === 0}
				<div class="text-sm text-on-surface-variant">{searchError}</div>
			{:else if query.trim() === ''}
				<div class="text-sm text-on-surface-variant">Type a key name to search.</div>
			{:else if keys.length === 0}
				<div class="text-sm text-on-surface-variant">No matches.</div>
			{/if}

			{#each keys as k (k.name)}
				{@const row = rows[k.name]}
				<div class="bg-surface-container-low rounded-[var(--radius-lg)] shadow-[var(--shadow-elevation-1)] p-4">
					<div class="flex items-start justify-between gap-3 mb-3">
						<code class="font-mono text-xs text-on-surface-variant bg-surface-container-high px-2 py-1 rounded-[var(--radius-sm)] break-all">
							{k.name}
						</code>
						{#if row && !('loading' in row) && !('error' in row)}
							{@const selectable = selectableInRow(row)}
							{#if selectable > 0}
								<div class="flex items-center gap-2">
									<button
										onclick={() => selectAllInRow(row)}
										class="text-xs text-primary hover:underline"
									>
										Select all ({selectable})
									</button>
									<button
										onclick={() => deselectRow(row)}
										class="text-xs text-on-surface-variant hover:underline"
									>
										Clear
									</button>
								</div>
							{/if}
						{/if}
					</div>

					{#if !row || 'loading' in row}
						<div class="text-xs text-on-surface-variant">Loading Phrase data…</div>
					{:else if 'error' in row}
						<div class="text-xs text-error">Error: {row.error}</div>
					{:else}
						{#if !row.phrase_key}
							<div class="text-xs text-warning mb-2">
								Not found in Phrase (cannot push to unknown key).
							</div>
						{/if}

						<div class="overflow-x-auto">
							<table class="w-full text-sm">
								<thead>
									<tr class="text-[11px] uppercase tracking-wider text-on-surface-variant">
										<th class="text-left font-medium pb-2 w-20">Locale</th>
										<th class="text-left font-medium pb-2">Phrase (current)</th>
										<th class="text-left font-medium pb-2">Local ({source})</th>
										<th class="text-right font-medium pb-2 w-24">Select</th>
									</tr>
								</thead>
								<tbody>
									{#each configuredLocales as locale}
										{@const phraseVal = row.phrase[locale.language]}
										{@const localSug = row.local[locale.language]}
										{@const localVal = previewValue(localSug, source)}
										{@const canSelect = !!row.phrase_key && !!localVal}
										{@const cid = cellId(locale.language, k.name)}
										{@const isSelected = selection.has(cid)}
										<tr class="border-t border-outline-variant/20 align-top">
											<td class="py-2 pr-3 font-medium text-xs uppercase text-on-surface-variant">
												{locale.language}
											</td>
											<td class="py-2 pr-3 text-on-surface">
												{#if phraseVal}
													<span class="whitespace-pre-wrap">{phraseVal.content}</span>
												{:else}
													<span class="text-on-surface-variant italic">—</span>
												{/if}
											</td>
											<td class="py-2 pr-3">
												{#if localVal}
													<span class="whitespace-pre-wrap text-on-surface">{localVal}</span>
													{#if localSug?.status === 'accepted'}
														<span class="ml-1 text-[10px] font-medium text-success bg-success-container/40 px-1.5 py-0.5 rounded-full">accepted</span>
													{/if}
													{#if localSug?.synced_at}
														<span class="ml-1 text-[10px] font-medium text-info bg-info-container/40 px-1.5 py-0.5 rounded-full">synced</span>
													{/if}
												{:else if localSug}
													<span class="text-on-surface-variant italic">
														(no {source})
													</span>
												{:else}
													<span class="text-on-surface-variant italic">no local entry</span>
												{/if}
											</td>
											<td class="py-2 text-right">
												<input
													type="checkbox"
													disabled={!canSelect}
													checked={isSelected}
													onchange={(e) => toggleCell(locale.language, k.name, (e.target as HTMLInputElement).checked)}
													class="w-4 h-4 rounded-[var(--radius-xs)] border-2 border-outline accent-primary cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
												/>
											</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>

						{#if allProjectLocales.length > configuredLocales.length}
							<p class="text-[11px] text-on-surface-variant mt-2">
								{allProjectLocales.length - configuredLocales.length} locale(s) hidden (no Phrase locale ID configured).
							</p>
						{/if}
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>
