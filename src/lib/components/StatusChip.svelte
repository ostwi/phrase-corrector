<script lang="ts">
	import type { SuggestionStatus } from '$lib/types.js';

	let { status, size = 'md' }: { status: SuggestionStatus; size?: 'sm' | 'md' } = $props();

	const labels: Record<SuggestionStatus, string> = {
		pending: 'Pending',
		accepted: 'Accepted',
		declined: 'Declined'
	};

	const styles: Record<SuggestionStatus, string> = {
		pending: 'bg-secondary-container text-on-secondary-container',
		accepted: 'bg-success-container text-on-success-container',
		declined: 'bg-error-container text-on-error-container'
	};

	const icons: Record<SuggestionStatus, string> = {
		pending: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
		accepted: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
		declined: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z'
	};
</script>

<span
	class="inline-flex items-center gap-1.5 rounded-[var(--radius-full)] font-medium
		{styles[status]}
		{size === 'sm' ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'}"
>
	<svg class="{size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'}" viewBox="0 0 24 24" fill="currentColor">
		<path d={icons[status]} />
	</svg>
	{labels[status]}
</span>
