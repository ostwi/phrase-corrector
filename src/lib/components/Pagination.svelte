<script lang="ts">
	import { goto } from '$app/navigation';
	import { page as pageState } from '$app/state';

	let { page, total, perPage = 20 }: { page: number; total: number; perPage?: number } = $props();

	const totalPages = $derived(Math.ceil(total / perPage));
	const hasPrev = $derived(page > 1);
	const hasNext = $derived(page < totalPages);

	function goToPage(p: number) {
		const params = new URLSearchParams(pageState.url.searchParams);
		if (p <= 1) {
			params.delete('page');
		} else {
			params.set('page', String(p));
		}
		goto(`?${params.toString()}`);
	}
</script>

{#if totalPages > 1}
	<div class="flex items-center justify-center gap-2 pt-4">
		<button
			onclick={() => goToPage(page - 1)}
			disabled={!hasPrev}
			class="w-10 h-10 rounded-[var(--radius-full)] flex items-center justify-center transition-all duration-200
				{hasPrev ? 'hover:bg-surface-container-highest text-on-surface cursor-pointer' : 'text-outline/40 cursor-not-allowed'}"
			aria-label="Previous page"
		>
			<svg class="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
				<path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" />
			</svg>
		</button>

		<span class="text-sm text-on-surface-variant px-3 font-medium tabular-nums">
			{page} / {totalPages}
		</span>

		<button
			onclick={() => goToPage(page + 1)}
			disabled={!hasNext}
			class="w-10 h-10 rounded-[var(--radius-full)] flex items-center justify-center transition-all duration-200
				{hasNext ? 'hover:bg-surface-container-highest text-on-surface cursor-pointer' : 'text-outline/40 cursor-not-allowed'}"
			aria-label="Next page"
		>
			<svg class="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
				<path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
			</svg>
		</button>
	</div>
{/if}
