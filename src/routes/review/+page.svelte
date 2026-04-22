<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { page as pageState } from '$app/state';
	import SuggestionCard from '$lib/components/SuggestionCard.svelte';
	import FilterSegment from '$lib/components/FilterSegment.svelte';
	import SearchBar from '$lib/components/SearchBar.svelte';
	import Pagination from '$lib/components/Pagination.svelte';
	import EditDialog from '$lib/components/EditDialog.svelte';
	import BulkActionBar from '$lib/components/BulkActionBar.svelte';
	import { addToast } from '$lib/components/Toast.svelte';
	import type { Suggestion } from '$lib/types.js';

	let { data } = $props();

	let selectedIds = $state(new Set<number>());
	let editingSuggestion = $state<Suggestion | null>(null);
	let editDialogOpen = $state(false);

	const selectedCount = $derived(selectedIds.size);

	const filterOptions = $derived([
		{ label: 'All', value: 'all', count: data.stats.total },
		{ label: 'Pending', value: 'pending', count: data.stats.pending },
		{ label: 'Accepted', value: 'accepted', count: data.stats.accepted },
		{ label: 'Declined', value: 'declined', count: data.stats.declined }
	]);

	function handleFilterChange(value: string) {
		const params = new URLSearchParams(pageState.url.searchParams);
		if (value === 'all') {
			params.delete('status');
		} else {
			params.set('status', value);
		}
		params.delete('page');
		goto(`?${params.toString()}`);
	}

	async function handleAccept(id: number) {
		try {
			const res = await fetch(`/api/suggestions/${id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ status: 'accepted' })
			});
			if (!res.ok) {
				addToast('Failed to accept translation', 'error');
				return;
			}
			addToast('Translation accepted', 'success');
			selectedIds.delete(id);
			await invalidateAll();
		} catch {
			addToast('Network error — please try again', 'error');
		}
	}

	async function handleDecline(id: number) {
		try {
			const res = await fetch(`/api/suggestions/${id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ status: 'declined' })
			});
			if (!res.ok) {
				addToast('Failed to decline translation', 'error');
				return;
			}
			addToast('Translation declined', 'info');
			selectedIds.delete(id);
			await invalidateAll();
		} catch {
			addToast('Network error — please try again', 'error');
		}
	}

	async function handleReset(id: number) {
		try {
			const res = await fetch(`/api/suggestions/${id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ status: 'pending' })
			});
			if (!res.ok) {
				addToast('Failed to reset suggestion', 'error');
				return;
			}
			addToast('Reset to pending', 'info');
			selectedIds.delete(id);
			await invalidateAll();
		} catch {
			addToast('Network error — please try again', 'error');
		}
	}

	function handleEdit(suggestion: Suggestion) {
		editingSuggestion = suggestion;
		editDialogOpen = true;
	}

	async function handleEditSave(id: number, finalTarget: string) {
		try {
			const res = await fetch(`/api/suggestions/${id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ status: 'accepted', final_target: finalTarget })
			});
			if (!res.ok) {
				addToast('Failed to save translation', 'error');
				return;
			}
			editDialogOpen = false;
			editingSuggestion = null;
			addToast('Translation saved', 'success');
			await invalidateAll();
		} catch {
			addToast('Network error — please try again', 'error');
		}
	}

	function handleSelect(id: number, checked: boolean) {
		if (checked) {
			selectedIds.add(id);
		} else {
			selectedIds.delete(id);
		}
		selectedIds = new Set(selectedIds);
	}

	async function handleBulkAccept() {
		try {
			const ids = Array.from(selectedIds);
			const res = await fetch('/api/suggestions/bulk', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ ids, action: 'accept' })
			});
			if (!res.ok) {
				addToast('Failed to accept translations', 'error');
				return;
			}
			addToast(`Accepted ${ids.length} translations`, 'success');
			selectedIds = new Set();
			await invalidateAll();
		} catch {
			addToast('Network error — please try again', 'error');
		}
	}

	async function handleBulkDecline() {
		try {
			const ids = Array.from(selectedIds);
			const res = await fetch('/api/suggestions/bulk', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ ids, action: 'decline' })
			});
			if (!res.ok) {
				addToast('Failed to decline translations', 'error');
				return;
			}
			addToast(`Declined ${ids.length} translations`, 'info');
			selectedIds = new Set();
			await invalidateAll();
		} catch {
			addToast('Network error — please try again', 'error');
		}
	}

	function clearSelection() {
		selectedIds = new Set();
	}
</script>

<svelte:head>
	<title>Review — Phrase Corrector</title>
</svelte:head>

<div class="space-y-6">
	<!-- Header -->
	<div class="flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-bold text-on-surface tracking-tight">Review Translations</h1>
			<p class="text-sm text-on-surface-variant mt-0.5">
				{data.total} translation{data.total !== 1 ? 's' : ''} found
			</p>
		</div>
	</div>

	<!-- Filters -->
	<div class="flex flex-col sm:flex-row gap-4">
		<div class="flex-1">
			<SearchBar />
		</div>
		<FilterSegment
			options={filterOptions}
			selected={data.status}
			onchange={handleFilterChange}
		/>
	</div>

	<!-- Bulk action bar -->
	<BulkActionBar
		count={selectedCount}
		onaccept={handleBulkAccept}
		ondecline={handleBulkDecline}
		onclear={clearSelection}
	/>

	<!-- Suggestions list -->
	{#if data.suggestions.length === 0}
		<div class="bg-surface-container-low rounded-[var(--radius-lg)] shadow-[var(--shadow-elevation-1)] p-12 text-center">
			<div class="w-14 h-14 mx-auto mb-4 rounded-full bg-surface-container-highest flex items-center justify-center">
				<svg class="w-7 h-7 text-on-surface-variant" viewBox="0 0 24 24" fill="currentColor">
					<path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" />
				</svg>
			</div>
			<h2 class="text-lg font-semibold text-on-surface mb-1">No results</h2>
			<p class="text-sm text-on-surface-variant">Try adjusting your search or filters, or import suggestions in <a href="/settings" class="text-primary font-medium">Settings</a>.</p>
		</div>
	{:else}
		<div class="space-y-4">
			{#each data.suggestions as suggestion (suggestion.id)}
				<SuggestionCard
					{suggestion}
					selected={selectedIds.has(suggestion.id)}
					onaccept={handleAccept}
					ondecline={handleDecline}
					onedit={handleEdit}
					onselect={handleSelect}
					onreset={handleReset}
				/>
			{/each}
		</div>

		<Pagination page={data.page} total={data.total} perPage={15} />
	{/if}
</div>

<!-- Edit dialog -->
<EditDialog
	suggestion={editingSuggestion}
	open={editDialogOpen}
	onclose={() => { editDialogOpen = false; editingSuggestion = null; }}
	onsave={handleEditSave}
/>
