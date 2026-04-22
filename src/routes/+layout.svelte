<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import Nav from '$lib/components/Nav.svelte';
	import Toast from '$lib/components/Toast.svelte';
	import ProjectLanguageSelector from '$lib/components/ProjectLanguageSelector.svelte';

	let { data, children } = $props();

	const isLoginPage = $derived(page.url.pathname === '/login');
</script>

{#if isLoginPage}
	<div class="min-h-dvh flex items-center justify-center bg-surface">
		{@render children()}
	</div>
{:else}
	<div class="min-h-dvh flex">
		<Nav />

		<main class="flex-1 ml-20 min-h-dvh">
			<div class="max-w-6xl mx-auto px-8 py-8">
				<ProjectLanguageSelector projects={data.projects} />
				{@render children()}
			</div>
		</main>
	</div>
{/if}

<Toast />
