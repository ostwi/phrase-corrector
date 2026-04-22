<script lang="ts">
	let { label, value, href, color = 'primary' }: {
		label: string;
		value: number;
		href?: string;
		color?: 'primary' | 'secondary' | 'success' | 'error' | 'warning';
	} = $props();

	const colorMap: Record<string, { bg: string; text: string; accent: string }> = {
		primary: { bg: 'bg-primary-container/60', text: 'text-on-primary-container', accent: 'bg-primary' },
		secondary: { bg: 'bg-secondary-container/60', text: 'text-on-secondary-container', accent: 'bg-secondary' },
		success: { bg: 'bg-success-container/60', text: 'text-on-success-container', accent: 'bg-success' },
		error: { bg: 'bg-error-container/60', text: 'text-on-error-container', accent: 'bg-error' },
		warning: { bg: 'bg-warning-container/60', text: 'text-on-warning-container', accent: 'bg-warning' }
	};

	const c = $derived(colorMap[color]);
</script>

<svelte:element
	this={href ? 'a' : 'div'}
	{href}
	class="group relative overflow-hidden rounded-[var(--radius-lg)] {c.bg} p-5 transition-all duration-200
		{href ? 'hover:shadow-[var(--shadow-elevation-2)] hover:scale-[1.02] cursor-pointer' : ''}"
>
	<!-- Accent bar -->
	<div class="absolute top-0 left-0 w-1 h-full {c.accent} rounded-r-full"></div>

	<div class="pl-3">
		<p class="text-sm font-medium {c.text} opacity-80 mb-1">{label}</p>
		<p class="text-3xl font-bold {c.text} tracking-tight">{value}</p>
	</div>
</svelte:element>
