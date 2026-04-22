<script lang="ts">
	interface Option {
		label: string;
		value: string;
		count?: number;
	}

	let { options, selected, onchange }: {
		options: Option[];
		selected: string;
		onchange: (value: string) => void;
	} = $props();
</script>

<div class="inline-flex rounded-[var(--radius-full)] bg-surface-container-high p-1 gap-0.5" role="radiogroup">
	{#each options as option}
		{@const active = selected === option.value}
		<button
			role="radio"
			aria-checked={active}
			onclick={() => onchange(option.value)}
			class="px-4 py-2 rounded-[var(--radius-full)] text-sm font-medium transition-all duration-200 whitespace-nowrap
				{active
					? 'bg-primary text-on-primary shadow-[var(--shadow-elevation-1)]'
					: 'text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface'}"
		>
			{option.label}
			{#if option.count !== undefined}
				<span class="ml-1 opacity-70">{option.count}</span>
			{/if}
		</button>
	{/each}
</div>
