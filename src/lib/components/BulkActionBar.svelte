<script lang="ts">
	let { count, onaccept, ondecline, onclear }: {
		count: number;
		onaccept: () => void;
		ondecline: () => void;
		onclear: () => void;
	} = $props();
</script>

{#if count > 0}
	<div class="sticky top-0 z-30 -mx-8 px-8 py-3 bg-primary-container/90 backdrop-blur-md border-b border-primary/10 flex items-center gap-4 animate-[slideDown_0.2s_ease-out]">
		<span class="text-sm font-medium text-on-primary-container">
			{count} selected
		</span>

		<div class="flex-1"></div>

		<button
			onclick={ondecline}
			class="px-4 py-2 rounded-[var(--radius-full)] text-sm font-medium bg-error-container text-on-error-container hover:shadow-[var(--shadow-elevation-1)] transition-all"
		>
			Decline Selected
		</button>

		<button
			onclick={onaccept}
			class="px-4 py-2 rounded-[var(--radius-full)] text-sm font-medium bg-success text-on-success hover:shadow-[var(--shadow-elevation-1)] transition-all"
		>
			Accept Selected
		</button>

		<button
			onclick={onclear}
			class="w-8 h-8 rounded-full flex items-center justify-center hover:bg-on-primary-container/10 transition-colors text-on-primary-container"
			aria-label="Clear selection"
		>
			<svg class="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
				<path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
			</svg>
		</button>
	</div>
{/if}

<style>
	@keyframes slideDown {
		from {
			opacity: 0;
			transform: translateY(-8px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}
</style>
