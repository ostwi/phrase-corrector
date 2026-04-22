<script lang="ts">
	import { page } from '$app/state';

	const items = [
		{
			href: '/',
			label: 'Dashboard',
			icon: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z'
		},
		{
			href: '/review',
			label: 'Review',
			icon: 'M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm-1 7V3.5L18.5 9H13zm-2.6 5.5l-2.9 3.8L7 16.7l2.1-2.7h5.8l2.1 2.7-1.5 1.6-2.9-3.8h-2.2z'
		},
		{
			href: '/push',
			label: 'Push',
			icon: 'M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z'
		},
		{
			href: '/settings',
			label: 'Settings',
			icon: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 00.12-.61l-1.92-3.32a.49.49 0 00-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 00-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.07.62-.07.94s.02.64.07.94l-2.03 1.58a.49.49 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z'
		}
	];

	function isActive(href: string): boolean {
		if (href === '/') return page.url.pathname === '/';
		return page.url.pathname.startsWith(href);
	}
</script>

<nav class="fixed left-0 top-0 h-full w-20 bg-surface-container flex flex-col items-center pt-6 pb-6 gap-2 z-40 border-r border-outline-variant/40">
	<!-- Logo mark -->
	<div class="mb-4 w-12 h-12 rounded-lg bg-primary flex items-center justify-center">
		<span class="text-on-primary font-bold text-lg font-mono">Pc</span>
	</div>

	<div class="flex-1 flex flex-col items-center gap-1 mt-2">
		{#each items as item}
			{@const active = isActive(item.href)}
			<a
				href={item.href}
				class="group flex flex-col items-center gap-0.5 w-full py-1 relative"
				aria-current={active ? 'page' : undefined}
			>
				<div
					class="w-14 h-8 rounded-[var(--radius-xl)] flex items-center justify-center transition-colors duration-200
						{active ? 'bg-primary-container' : 'group-hover:bg-surface-container-highest'}"
				>
					<svg
						class="w-5 h-5 transition-colors duration-200
							{active ? 'text-on-primary-container' : 'text-on-surface-variant'}"
						viewBox="0 0 24 24"
						fill="currentColor"
					>
						<path d={item.icon} />
					</svg>
				</div>
				<span
					class="text-[11px] font-medium transition-colors duration-200
						{active ? 'text-on-surface' : 'text-on-surface-variant'}"
				>
					{item.label}
				</span>
			</a>
		{/each}
	</div>

	<!-- Bottom indicator -->
	<div class="w-8 h-1 rounded-full bg-outline-variant/50"></div>
</nav>
