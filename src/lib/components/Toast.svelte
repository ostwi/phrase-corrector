<script lang="ts" module>
	export type ToastType = 'success' | 'error' | 'info';

	interface Toast {
		id: number;
		message: string;
		type: ToastType;
	}

	let toasts = $state<Toast[]>([]);
	let nextId = 0;

	export function addToast(message: string, type: ToastType = 'info') {
		const id = nextId++;
		toasts.push({ id, message, type });
		setTimeout(() => {
			toasts = toasts.filter((t) => t.id !== id);
		}, 4000);
	}
</script>

<script lang="ts">
	function dismiss(id: number) {
		toasts = toasts.filter((t) => t.id !== id);
	}
</script>

{#if toasts.length > 0}
	<div class="fixed bottom-6 right-6 z-50 flex flex-col gap-3 max-w-sm">
		{#each toasts as toast (toast.id)}
			<div
				class="flex items-center gap-3 px-5 py-3.5 rounded-lg shadow-[var(--shadow-elevation-3)] animate-[slideUp_0.3s_ease-out]
					{toast.type === 'success' ? 'bg-success-container text-on-success-container' : ''}
					{toast.type === 'error' ? 'bg-error-container text-on-error-container' : ''}
					{toast.type === 'info' ? 'bg-inverse-surface text-inverse-on-surface' : ''}"
			>
				<span class="text-sm font-medium flex-1">{toast.message}</span>
				<button
					onclick={() => dismiss(toast.id)}
					class="ml-2 opacity-70 hover:opacity-100 transition-opacity text-current"
					aria-label="Dismiss"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M18 6L6 18M6 6l12 12" />
					</svg>
				</button>
			</div>
		{/each}
	</div>
{/if}

<style>
	@keyframes slideUp {
		from {
			opacity: 0;
			transform: translateY(16px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}
</style>
