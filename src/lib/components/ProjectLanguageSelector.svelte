<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { ProjectWithLocales } from '$lib/types.js';

	let { projects }: { projects: ProjectWithLocales[] } = $props();

	const currentProject = $derived(page.url.searchParams.get('project') ?? projects[0]?.id ?? '');
	const currentLanguage = $derived(page.url.searchParams.get('language') ?? projects.find(p => p.id === currentProject)?.locales[0]?.language ?? '');

	const selectedProject = $derived(projects.find((p) => p.id === currentProject));
	const availableLanguages = $derived(selectedProject?.locales ?? []);

	function handleProjectChange(e: Event) {
		const value = (e.target as HTMLSelectElement).value;
		const params = new URLSearchParams(page.url.searchParams);
		params.set('project', value);
		// Reset language to first available for new project
		const proj = projects.find((p) => p.id === value);
		const firstLang = proj?.locales[0]?.language;
		if (firstLang) {
			params.set('language', firstLang);
		} else {
			params.delete('language');
		}
		params.delete('page');
		goto(`${page.url.pathname}?${params.toString()}`);
	}

	function handleLanguageChange(e: Event) {
		const value = (e.target as HTMLSelectElement).value;
		const params = new URLSearchParams(page.url.searchParams);
		params.set('language', value);
		params.delete('page');
		goto(`${page.url.pathname}?${params.toString()}`);
	}
</script>

{#if projects.length > 0}
	<div class="flex items-center gap-3 mb-6">
		<div class="flex items-center gap-2 bg-surface-container-high rounded-[var(--radius-full)] pl-4 pr-1 py-1">
			<svg class="w-4 h-4 text-on-surface-variant flex-shrink-0" viewBox="0 0 24 24" fill="currentColor">
				<path d="M20 6h-8l-2-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2z" />
			</svg>
			<select
				value={currentProject}
				onchange={handleProjectChange}
				class="bg-transparent text-sm font-medium text-on-surface py-1.5 pr-6 outline-none cursor-pointer appearance-none"
			>
				{#each projects as project}
					<option value={project.id}>{project.name}</option>
				{/each}
			</select>
		</div>

		{#if availableLanguages.length > 0}
			<div class="flex items-center gap-2 bg-surface-container-high rounded-[var(--radius-full)] pl-4 pr-1 py-1">
				<svg class="w-4 h-4 text-on-surface-variant flex-shrink-0" viewBox="0 0 24 24" fill="currentColor">
					<path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zm6.93 6h-2.95c-.32-1.25-.78-2.45-1.38-3.56 1.84.63 3.37 1.91 4.33 3.56zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zM5.08 16h2.95c.32 1.25.78 2.45 1.38 3.56-1.84-.63-3.37-1.9-4.33-3.56zM8.03 8H5.08c.96-1.66 2.49-2.93 4.33-3.56C8.81 5.55 8.35 6.75 8.03 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95c-.96 1.65-2.49 2.93-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z" />
				</svg>
				<select
					value={currentLanguage}
					onchange={handleLanguageChange}
					class="bg-transparent text-sm font-medium text-on-surface py-1.5 pr-6 outline-none cursor-pointer appearance-none"
				>
					{#each availableLanguages as locale}
						<option value={locale.language}>{locale.language.toUpperCase()}</option>
					{/each}
				</select>
			</div>
		{/if}
	</div>
{:else}
	<div class="mb-6 px-4 py-3 bg-warning-container/40 rounded-[var(--radius-md)] text-sm text-on-warning-container">
		No projects configured. <a href="/settings" class="font-medium underline">Go to Settings</a> to add a project.
	</div>
{/if}
