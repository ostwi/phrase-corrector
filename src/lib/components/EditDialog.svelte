<script lang="ts">
	import type { Suggestion } from '$lib/types.js';

	let { suggestion, open = false, onclose, onsave }: {
		suggestion: Suggestion | null;
		open: boolean;
		onclose: () => void;
		onsave: (id: number, finalTarget: string) => void;
	} = $props();

	let editValue = $state('');

	$effect(() => {
		if (suggestion && open) {
			editValue = suggestion.final_target || suggestion.suggested_target;
		}
	});

	function handleSave() {
		if (suggestion && editValue.trim()) {
			onsave(suggestion.id, editValue.trim());
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') onclose();
		if (e.key === 'Enter' && e.metaKey) handleSave();
	}
</script>

{#if open && suggestion}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div
		class="fixed inset-0 z-50 flex items-center justify-center p-6"
		role="dialog"
		aria-modal="true"
		aria-labelledby="edit-dialog-title"
		onkeydown={handleKeydown}
	>
		<!-- Scrim -->
		<button
			class="absolute inset-0 bg-black/40 backdrop-blur-sm"
			onclick={onclose}
			aria-label="Close dialog"
			tabindex="-1"
		></button>

		<!-- Dialog -->
		<div class="relative bg-surface-container-low rounded-[var(--radius-lg)] shadow-[var(--shadow-elevation-4)] w-full max-w-2xl max-h-[85vh] overflow-y-auto animate-[dialogIn_0.2s_ease-out]">
			<div class="p-6">
				<h2 id="edit-dialog-title" class="text-xl font-semibold text-on-surface mb-6">Edit Translation</h2>

				<!-- Reference info -->
				<div class="space-y-3 mb-6">
					<div>
						<label class="text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-1 block">Key</label>
						<p class="font-mono text-sm text-on-surface bg-surface-container-high rounded-[var(--radius-sm)] px-3 py-2 break-all">{suggestion.key}</p>
					</div>

					<div class="grid grid-cols-2 gap-3">
						<div>
							<label class="text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-1 block">English</label>
							<p class="text-sm text-on-surface bg-surface-container-high rounded-[var(--radius-sm)] px-3 py-2">{suggestion.en}</p>
						</div>
						<div>
							<label class="text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-1 block">Current</label>
							<p class="text-sm text-error bg-error-container/30 rounded-[var(--radius-sm)] px-3 py-2">{suggestion.current_target}</p>
						</div>
					</div>

					<div>
						<label class="text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-1 block">AI Suggestion</label>
						<p class="text-sm text-success bg-success-container/30 rounded-[var(--radius-sm)] px-3 py-2">{suggestion.suggested_target}</p>
					</div>
				</div>

				<!-- Edit field -->
				<div class="mb-6">
					<label for="edit-translation" class="text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-1 block">
						Your translation
					</label>
					<textarea
						id="edit-translation"
						bind:value={editValue}
						rows="3"
						class="w-full px-4 py-3 bg-surface-container-highest rounded-[var(--radius-md)] text-sm text-on-surface border-2 border-outline-variant/50 outline-none transition-all duration-200
							focus:border-primary focus:shadow-[0_0_0_1px_var(--color-primary)]
							placeholder:text-on-surface-variant/50"
						placeholder="Enter your translation..."
					></textarea>
					<p class="text-xs text-on-surface-variant mt-1.5 opacity-70">
						Press <kbd class="px-1.5 py-0.5 bg-surface-container-high rounded text-[10px] font-mono">Cmd+Enter</kbd> to save
					</p>
				</div>

				<!-- Actions -->
				<div class="flex justify-end gap-3">
					<button
						onclick={onclose}
						class="px-5 py-2.5 rounded-[var(--radius-full)] text-sm font-medium text-primary hover:bg-primary/8 transition-colors"
					>
						Cancel
					</button>
					<button
						onclick={handleSave}
						class="px-5 py-2.5 rounded-[var(--radius-full)] text-sm font-medium bg-primary text-on-primary hover:bg-primary-hover shadow-[var(--shadow-elevation-1)] hover:shadow-[var(--shadow-elevation-2)] transition-all"
					>
						Save & Accept
					</button>
				</div>
			</div>
		</div>
	</div>
{/if}

<style>
	@keyframes dialogIn {
		from {
			opacity: 0;
			transform: scale(0.95) translateY(8px);
		}
		to {
			opacity: 1;
			transform: scale(1) translateY(0);
		}
	}
</style>
