<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';

	let { placeholder = 'Search translations...' }: { placeholder?: string } = $props();

	let value = $state(page.url.searchParams.get('search') ?? '');
	let timeout: ReturnType<typeof setTimeout>;

	function handleInput(e: Event) {
		const input = e.target as HTMLInputElement;
		value = input.value;

		clearTimeout(timeout);
		timeout = setTimeout(() => {
			const params = new URLSearchParams(page.url.searchParams);
			if (value) {
				params.set('search', value);
			} else {
				params.delete('search');
			}
			params.delete('page');
			goto(`?${params.toString()}`, { replaceState: true, keepFocus: true });
		}, 300);
	}

	function clear() {
		value = '';
		const params = new URLSearchParams(page.url.searchParams);
		params.delete('search');
		params.delete('page');
		goto(`?${params.toString()}`, { replaceState: true });
	}
</script>

<div class="relative">
	<svg
		class="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-on-surface-variant pointer-events-none"
		viewBox="0 0 24 24"
		fill="currentColor"
	>
		<path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" />
	</svg>
	<input
		type="text"
		{placeholder}
		{value}
		oninput={handleInput}
		class="w-full pl-12 pr-10 py-3 bg-surface-container-high rounded-[var(--radius-full)] text-sm text-on-surface placeholder:text-on-surface-variant/60 border-none outline-none transition-all duration-200
			focus:bg-surface-container-highest focus:shadow-[var(--shadow-elevation-1)]"
	/>
	{#if value}
		<button
			onclick={clear}
			class="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-on-surface-variant/10 flex items-center justify-center hover:bg-on-surface-variant/20 transition-colors"
			aria-label="Clear search"
		>
			<svg class="w-4 h-4 text-on-surface-variant" viewBox="0 0 24 24" fill="currentColor">
				<path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
			</svg>
		</button>
	{/if}
</div>
