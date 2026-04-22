<script lang="ts">
	import type { Suggestion } from '$lib/types.js';
	import StatusChip from './StatusChip.svelte';

	let {
		suggestion,
		selected = false,
		onaccept,
		ondecline,
		onedit,
		onselect,
		onreset
	}: {
		suggestion: Suggestion;
		selected?: boolean;
		onaccept: (id: number) => void;
		ondecline: (id: number) => void;
		onedit: (suggestion: Suggestion) => void;
		onselect: (id: number, checked: boolean) => void;
		onreset: (id: number) => void;
	} = $props();

	const isResolved = $derived(suggestion.status !== 'pending');
	const wasEdited = $derived(suggestion.edited_at !== null);
	const isSynced = $derived(suggestion.synced_at !== null);
</script>

<div
	class="group relative bg-surface-container-low rounded-[var(--radius-lg)] shadow-[var(--shadow-elevation-1)] hover:shadow-[var(--shadow-elevation-2)] transition-all duration-200 overflow-hidden
		{selected ? 'ring-2 ring-primary' : ''}
		{isResolved ? 'opacity-80 hover:opacity-100' : ''}"
>
	<!-- Top bar: checkbox + key + status -->
	<div class="flex items-start gap-3 px-5 pt-4 pb-3">
		<label class="flex items-center mt-0.5 cursor-pointer">
			<input
				type="checkbox"
				checked={selected}
				onchange={(e) => onselect(suggestion.id, (e.target as HTMLInputElement).checked)}
				class="w-4.5 h-4.5 rounded-[var(--radius-xs)] border-2 border-outline accent-primary cursor-pointer"
			/>
		</label>

		<div class="flex-1 min-w-0">
			<div class="flex items-center gap-2 flex-wrap">
				<code class="font-mono text-xs text-on-surface-variant bg-surface-container-high px-2 py-0.5 rounded-[var(--radius-sm)] break-all leading-relaxed">
					{suggestion.key}
				</code>
				<StatusChip status={suggestion.status} size="sm" />
				{#if isSynced}
					<span class="inline-flex items-center gap-1 text-[10px] font-medium text-info bg-info-container/40 px-2 py-0.5 rounded-full">
						<svg class="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
							<path d="M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z" />
						</svg>
						Synced
					</span>
				{/if}
				{#if wasEdited}
					<span class="text-[10px] font-medium text-warning bg-warning-container/40 px-2 py-0.5 rounded-full">
						Edited
					</span>
				{/if}
			</div>
		</div>
	</div>

	<!-- English source -->
	<div class="px-5 pb-3">
		<p class="text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-1">English</p>
		<p class="text-sm text-on-surface">{suggestion.en}</p>
	</div>

	<!-- Translation comparison -->
	<div class="grid grid-cols-2 gap-px bg-outline-variant/20 mx-5 rounded-[var(--radius-md)] overflow-hidden mb-3">
		<div class="bg-error-container/20 p-3">
			<p class="text-[10px] font-semibold text-error uppercase tracking-wider mb-1.5">Current</p>
			<p class="text-sm text-on-surface leading-relaxed">{suggestion.current_target}</p>
		</div>
		<div class="bg-success-container/20 p-3">
			<p class="text-[10px] font-semibold text-success uppercase tracking-wider mb-1.5">
				{suggestion.status === 'accepted' && suggestion.final_target ? 'Accepted' : 'Suggested'}
			</p>
			<p class="text-sm text-on-surface leading-relaxed">
				{suggestion.status === 'accepted' && suggestion.final_target ? suggestion.final_target : suggestion.suggested_target}
			</p>
		</div>
	</div>

	<!-- Issue callout -->
	<div class="mx-5 mb-4 px-3.5 py-2.5 bg-surface-container rounded-[var(--radius-sm)] border-l-3 border-outline-variant">
		<p class="text-xs text-on-surface-variant leading-relaxed">
			<span class="font-semibold">Issue:</span>
			{suggestion.issue}
		</p>
	</div>

	<!-- Action buttons -->
	{#if suggestion.status === 'pending'}
		<div class="flex items-center gap-2 px-5 pb-4">
			<button
				onclick={() => onaccept(suggestion.id)}
				class="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--radius-full)] text-sm font-medium bg-success-container text-on-success-container hover:shadow-[var(--shadow-elevation-1)] active:scale-[0.98] transition-all"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
					<path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
				</svg>
				Accept
			</button>

			<button
				onclick={() => ondecline(suggestion.id)}
				class="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--radius-full)] text-sm font-medium bg-error-container text-on-error-container hover:shadow-[var(--shadow-elevation-1)] active:scale-[0.98] transition-all"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
					<path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
				</svg>
				Decline
			</button>

			<button
				onclick={() => onedit(suggestion)}
				class="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--radius-full)] text-sm font-medium text-primary hover:bg-primary/8 active:scale-[0.98] transition-all"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
					<path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
				</svg>
				Edit
			</button>
		</div>
	{:else}
		<div class="flex items-center gap-2 px-5 pb-4">
			<button
				onclick={() => onedit(suggestion)}
				class="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--radius-full)] text-sm font-medium text-primary hover:bg-primary/8 transition-all"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
					<path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
				</svg>
				Edit
			</button>
			<button
				onclick={() => onreset(suggestion.id)}
				class="inline-flex items-center gap-1.5 px-3 py-2 rounded-[var(--radius-full)] text-xs font-medium text-on-surface-variant hover:bg-surface-container-highest transition-all"
			>
				Reset to Pending
			</button>
		</div>
	{/if}
</div>
