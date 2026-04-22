<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { addToast } from '$lib/components/Toast.svelte';
	import type { ProjectWithLocales } from '$lib/types.js';

	let { data } = $props();

	// API Token
	let tokenInput = $state('');
	let showToken = $state(false);
	let testing = $state(false);
	let connectionStatus = $state<'unknown' | 'success' | 'error'>('unknown');

	// New project form
	let newProjectId = $state('');
	let newProjectName = $state('');
	let showNewProjectForm = $state(false);

	// New language form
	let addingLanguageTo = $state<string | null>(null);
	let newLanguageCode = $state('');

	// Phrase project mapping
	let phraseProjects = $state<{ id: string; name: string }[]>([]);
	let phraseLocales = $state<Record<string, { id: string; name: string; code: string }[]>>({});
	let loadingPhraseProjects = $state(false);

	// Import
	let importProject = $state('');
	let importLanguage = $state('');
	let importFile = $state<File | null>(null);
	let importing = $state(false);
	let filenameWarning = $state('');

	$effect(() => {
		tokenInput = data.settings.api_token ?? '';
	});

	$effect(() => {
		if (data.settings.api_token) {
			connectionStatus = 'success';
			loadPhraseProjects();
		}
	});

	// Derived: available languages for selected import project
	const importProjectLocales = $derived(
		data.projects.find((p: ProjectWithLocales) => p.id === importProject)?.locales ?? []
	);

	// Clear suggestions
	let clearProject = $state('');
	let clearLanguage = $state('');
	let clearing = $state(false);

	const clearProjectLocales = $derived(
		data.projects.find((p: ProjectWithLocales) => p.id === clearProject)?.locales ?? []
	);

	async function saveToken() {
		await fetch('/api/settings', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ api_token: tokenInput })
		});
		addToast('API token saved', 'success');
		connectionStatus = 'unknown';
		await invalidateAll();
	}

	async function testConnection() {
		testing = true;
		connectionStatus = 'unknown';
		try {
			await saveToken();
			const res = await fetch('/api/phrase/test', { method: 'POST' });
			const result = (await res.json()) as { connected: boolean };
			connectionStatus = result.connected ? 'success' : 'error';
			if (result.connected) {
				addToast('Connected to Phrase', 'success');
				await loadPhraseProjects();
			} else {
				addToast('Connection failed — check your token', 'error');
			}
		} catch {
			connectionStatus = 'error';
			addToast('Connection failed', 'error');
		} finally {
			testing = false;
		}
	}

	async function loadPhraseProjects() {
		loadingPhraseProjects = true;
		try {
			const res = await fetch('/api/phrase/projects');
			if (res.ok) phraseProjects = await res.json();
		} catch { /* silent */ }
		finally { loadingPhraseProjects = false; }
	}

	async function loadPhraseLocales(phraseProjectId: string) {
		try {
			const res = await fetch(`/api/phrase/locales?phrase_project_id=${encodeURIComponent(phraseProjectId)}`);
			if (res.ok) {
				phraseLocales[phraseProjectId] = await res.json();
			}
		} catch { /* silent */ }
	}

	async function createProject() {
		if (!newProjectId || !newProjectName) return;
		try {
			const res = await fetch('/api/projects', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: newProjectId, name: newProjectName })
			});
			if (!res.ok) {
				const err = (await res.json()) as { message?: string };
				addToast(err.message || 'Failed to create project', 'error');
				return;
			}
			addToast(`Project "${newProjectName}" created`, 'success');
			newProjectId = '';
			newProjectName = '';
			showNewProjectForm = false;
			await invalidateAll();
		} catch {
			addToast('Failed to create project', 'error');
		}
	}

	async function renameProject(oldId: string, currentName: string) {
		const newId = prompt('New project slug (ID):', oldId);
		if (!newId || newId === oldId) return;
		const newName = prompt('New display name:', currentName);
		if (!newName) return;
		try {
			const res = await fetch(`/api/projects/${oldId}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: newId, name: newName })
			});
			if (!res.ok) {
				const err = (await res.json()) as { message?: string };
				addToast(err.message || 'Failed to rename project', 'error');
				return;
			}
			addToast(`Project renamed to "${newName}"`, 'success');
			await invalidateAll();
		} catch {
			addToast('Failed to rename project', 'error');
		}
	}

	async function deleteProject(id: string) {
		if (!confirm(`Delete project "${id}" and all its suggestions?`)) return;
		await fetch(`/api/projects/${id}`, { method: 'DELETE' });
		addToast('Project deleted', 'info');
		await invalidateAll();
	}

	async function updatePhraseProjectId(projectId: string, phraseProjectId: string) {
		await fetch(`/api/projects/${projectId}`, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ phrase_project_id: phraseProjectId || null })
		});
		if (phraseProjectId) {
			await loadPhraseLocales(phraseProjectId);
		}
		addToast('Phrase project updated', 'success');
		await invalidateAll();
	}

	async function addLanguage(projectId: string) {
		if (!newLanguageCode) return;
		await fetch(`/api/projects/${projectId}/locales`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ language: newLanguageCode.toLowerCase() })
		});
		addToast(`Language "${newLanguageCode}" added`, 'success');
		newLanguageCode = '';
		addingLanguageTo = null;
		await invalidateAll();
	}

	async function removeLanguage(projectId: string, language: string) {
		if (!confirm(`Remove "${language}" from this project? All suggestions for this language will be deleted.`)) return;
		await fetch(`/api/projects/${projectId}/locales`, {
			method: 'DELETE',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ language })
		});
		addToast(`Language "${language}" removed`, 'info');
		await invalidateAll();
	}

	async function updatePhraseLocaleId(projectId: string, language: string, phraseLocaleId: string) {
		await fetch(`/api/projects/${projectId}/locales`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ language, phrase_locale_id: phraseLocaleId || null })
		});
		addToast('Locale mapping saved', 'success');
		await invalidateAll();
	}

	function parseFilename(filename: string): { project: string; language: string } | null {
		const match = filename.match(/^(.+)_([a-z]{2})\.json$/i);
		if (!match) return null;
		return { project: match[1], language: match[2].toLowerCase() };
	}

	function handleFileSelect(e: Event) {
		const input = e.target as HTMLInputElement;
		importFile = input.files?.[0] ?? null;
		filenameWarning = '';

		if (!importFile) return;

		const parsed = parseFilename(importFile.name);
		if (!parsed) {
			filenameWarning = `Could not detect project/language from "${importFile.name}". Expected format: project_language.json`;
			return;
		}

		const matchedProject = data.projects.find(
			(p: ProjectWithLocales) => p.id === parsed.project
		);

		if (matchedProject) {
			importProject = matchedProject.id;
			importLanguage = parsed.language;
		} else {
			importProject = '';
			importLanguage = '';
			filenameWarning = `Project "${parsed.project}" not found. Create it in the Projects section above.`;
		}
	}

	async function handleImport() {
		if (!importProject || !importLanguage || !importFile) {
			addToast('Select project, language, and file', 'error');
			return;
		}
		importing = true;
		try {
			const formData = new FormData();
			formData.set('project', importProject);
			formData.set('language', importLanguage);
			formData.set('file', importFile);

			const res = await fetch('/api/suggestions', { method: 'POST', body: formData });
			const result = (await res.json()) as { message?: string; imported?: number; total?: number };
			if (!res.ok) {
				addToast(result.message || 'Import failed', 'error');
				return;
			}
			addToast(`Imported ${result.imported} of ${result.total} suggestions`, 'success');
			importFile = null;
			filenameWarning = '';
			await invalidateAll();
		} catch {
			addToast('Import failed', 'error');
		} finally {
			importing = false;
		}
	}

	async function resetStatuses() {
		if (!confirm('Reset all suggestions to pending? This will clear sync status too.')) return;
		try {
			await fetch('/api/suggestions/bulk', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ action: 'reset' })
			});
			addToast('All statuses reset', 'info');
			await invalidateAll();
		} catch {
			addToast('Reset failed', 'error');
		}
	}

	async function handleClearSuggestions() {
		if (!clearProject) return;
		clearing = true;
		try {
			const qs = new URLSearchParams({ project: clearProject, per_page: '1' });
			if (clearLanguage) qs.set('language', clearLanguage);
			const countRes = await fetch(`/api/suggestions?${qs}`);
			const { total } = (await countRes.json()) as { total: number };

			if (total === 0) {
				addToast('No suggestions to clear', 'info');
				return;
			}

			const scope = clearLanguage
				? `project "${clearProject}" / language "${clearLanguage}"`
				: `project "${clearProject}"`;
			if (!confirm(`Delete ${total} suggestion${total === 1 ? '' : 's'} for ${scope}? This cannot be undone.`)) return;

			const res = await fetch('/api/suggestions/bulk', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					action: 'clear',
					project: clearProject,
					language: clearLanguage || undefined
				})
			});
			const { deleted } = (await res.json()) as { deleted: number };
			addToast(`Deleted ${deleted} suggestion${deleted === 1 ? '' : 's'}`, 'info');
			await invalidateAll();
		} catch {
			addToast('Clear failed', 'error');
		} finally {
			clearing = false;
		}
	}
</script>

<svelte:head>
	<title>Settings — Phrase Corrector</title>
</svelte:head>

<div class="space-y-8 max-w-3xl">
	<div>
		<h1 class="text-2xl font-bold text-on-surface tracking-tight">Settings</h1>
		<p class="text-sm text-on-surface-variant mt-0.5">Configure projects, Phrase API, and import data</p>
	</div>

	<!-- ─── Phrase API Token ─── -->
	<div class="bg-surface-container-low rounded-[var(--radius-lg)] shadow-[var(--shadow-elevation-1)] overflow-hidden">
		<div class="px-6 py-4 border-b border-outline-variant/30">
			<h2 class="text-base font-semibold text-on-surface">Phrase API</h2>
			<p class="text-xs text-on-surface-variant mt-0.5">Shared API token for all projects</p>
		</div>
		<div class="p-6">
			<label for="api-token" class="text-sm font-medium text-on-surface mb-1.5 block">API Token</label>
			<div class="flex gap-2">
				<div class="relative flex-1">
					<input
						id="api-token"
						type={showToken ? 'text' : 'password'}
						bind:value={tokenInput}
						placeholder="Enter your Phrase API token"
						class="w-full px-4 py-2.5 bg-surface-container-highest rounded-[var(--radius-md)] text-sm text-on-surface border border-outline-variant/50 outline-none transition-all
							focus:border-primary focus:shadow-[0_0_0_1px_var(--color-primary)]
							placeholder:text-on-surface-variant/50"
					/>
					<button
						onclick={() => showToken = !showToken}
						class="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface transition-colors"
						aria-label={showToken ? 'Hide token' : 'Show token'}
					>
						<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
							{#if showToken}
								<path d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z" />
							{:else}
								<path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z" />
							{/if}
						</svg>
					</button>
				</div>
				<button
					onclick={testConnection}
					disabled={!tokenInput || testing}
					class="px-5 py-2.5 rounded-[var(--radius-full)] text-sm font-medium bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 transition-all whitespace-nowrap"
				>
					{testing ? 'Testing...' : 'Test & Save'}
				</button>
			</div>
			{#if connectionStatus === 'success'}
				<p class="text-xs text-success mt-1.5 flex items-center gap-1">
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" /></svg>
					Connected
				</p>
			{:else if connectionStatus === 'error'}
				<p class="text-xs text-error mt-1.5 flex items-center gap-1">
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
					Connection failed
				</p>
			{/if}
		</div>
	</div>

	<!-- ─── Projects ─── -->
	<div class="bg-surface-container-low rounded-[var(--radius-lg)] shadow-[var(--shadow-elevation-1)] overflow-hidden">
		<div class="px-6 py-4 border-b border-outline-variant/30 flex items-center justify-between">
			<div>
				<h2 class="text-base font-semibold text-on-surface">Projects</h2>
				<p class="text-xs text-on-surface-variant mt-0.5">Configure projects and their Phrase mappings</p>
			</div>
			<button
				onclick={() => showNewProjectForm = !showNewProjectForm}
				class="px-4 py-2 rounded-[var(--radius-full)] text-sm font-medium bg-primary text-on-primary hover:bg-primary-hover transition-all"
			>
				+ Add Project
			</button>
		</div>

		<div class="p-6 space-y-6">
			<!-- New project form -->
			{#if showNewProjectForm}
				<div class="p-4 bg-surface-container rounded-[var(--radius-md)] space-y-3">
					<div class="grid grid-cols-2 gap-3">
						<div>
							<label for="new-project-id" class="text-xs font-medium text-on-surface-variant mb-1 block">Slug (ID)</label>
							<input
								id="new-project-id"
								bind:value={newProjectId}
								placeholder="e.g. console"
								class="w-full px-3 py-2 bg-surface-container-highest rounded-[var(--radius-sm)] text-sm border border-outline-variant/50 outline-none focus:border-primary"
							/>
						</div>
						<div>
							<label for="new-project-name" class="text-xs font-medium text-on-surface-variant mb-1 block">Display Name</label>
							<input
								id="new-project-name"
								bind:value={newProjectName}
								placeholder="e.g. Console"
								class="w-full px-3 py-2 bg-surface-container-highest rounded-[var(--radius-sm)] text-sm border border-outline-variant/50 outline-none focus:border-primary"
							/>
						</div>
					</div>
					<div class="flex gap-2">
						<button onclick={createProject} class="px-4 py-2 rounded-[var(--radius-full)] text-sm font-medium bg-primary text-on-primary hover:bg-primary-hover transition-all">
							Create
						</button>
						<button onclick={() => showNewProjectForm = false} class="px-4 py-2 rounded-[var(--radius-full)] text-sm font-medium text-on-surface-variant hover:bg-surface-container-highest transition-colors">
							Cancel
						</button>
					</div>
				</div>
			{/if}

			<!-- Project list -->
			{#each data.projects as project (project.id)}
				<div class="border border-outline-variant/30 rounded-[var(--radius-md)] overflow-hidden">
					<div class="px-4 py-3 bg-surface-container-high/50 flex items-center justify-between">
						<div>
							<span class="text-sm font-semibold text-on-surface">{project.name}</span>
							<span class="text-xs text-on-surface-variant ml-2 font-mono">{project.id}</span>
						</div>
						<div class="flex gap-3">
							<button
								onclick={() => renameProject(project.id, project.name)}
								class="text-xs text-primary hover:text-primary-hover transition-colors"
							>
								Rename
							</button>
							<button
								onclick={() => deleteProject(project.id)}
								class="text-xs text-error hover:text-error/80 transition-colors"
							>
								Delete
							</button>
						</div>
					</div>

					<div class="p-4 space-y-3">
						<!-- Phrase project mapping -->
						<div>
							<label class="text-xs font-medium text-on-surface-variant mb-1 block">Phrase Project</label>
							<select
								value={project.phrase_project_id ?? ''}
								onchange={(e) => updatePhraseProjectId(project.id, (e.target as HTMLSelectElement).value)}
								class="w-full px-3 py-2 bg-surface-container-highest rounded-[var(--radius-sm)] text-sm border border-outline-variant/50 outline-none focus:border-primary cursor-pointer"
							>
								<option value="">{loadingPhraseProjects ? 'Loading...' : 'Select Phrase project'}</option>
								{#each phraseProjects as pp}
									<option value={pp.id}>{pp.name}</option>
								{/each}
							</select>
						</div>

						<!-- Languages -->
						<div>
							<div class="flex items-center justify-between mb-2">
								<span class="text-xs font-medium text-on-surface-variant">Languages</span>
								<button
									onclick={() => { addingLanguageTo = addingLanguageTo === project.id ? null : project.id; newLanguageCode = ''; }}
									class="text-xs text-primary font-medium hover:text-primary-hover transition-colors"
								>
									+ Add Language
								</button>
							</div>

							{#if addingLanguageTo === project.id}
								<div class="flex gap-2 mb-2">
									<input
										bind:value={newLanguageCode}
										placeholder="e.g. pl, de, fr"
										class="flex-1 px-3 py-1.5 bg-surface-container-highest rounded-[var(--radius-sm)] text-sm border border-outline-variant/50 outline-none focus:border-primary"
									/>
									<button onclick={() => addLanguage(project.id)} class="px-3 py-1.5 rounded-[var(--radius-full)] text-xs font-medium bg-primary text-on-primary">Add</button>
								</div>
							{/if}

							{#if project.locales.length === 0}
								<p class="text-xs text-on-surface-variant/60 italic">No languages configured</p>
							{:else}
								<div class="space-y-2">
									{#each project.locales as locale}
										<div class="flex items-center gap-2 px-3 py-2 bg-surface-container rounded-[var(--radius-sm)]">
											<span class="text-sm font-medium text-on-surface w-10">{locale.language.toUpperCase()}</span>
											{#if project.phrase_project_id && phraseLocales[project.phrase_project_id]}
												<select
													value={locale.phrase_locale_id ?? ''}
													onchange={(e) => updatePhraseLocaleId(project.id, locale.language, (e.target as HTMLSelectElement).value)}
													class="flex-1 px-2 py-1 bg-surface-container-highest rounded text-xs border border-outline-variant/50 outline-none focus:border-primary cursor-pointer"
												>
													<option value="">Map to Phrase locale...</option>
													{#each phraseLocales[project.phrase_project_id] as pl}
														<option value={pl.id}>{pl.name} ({pl.code})</option>
													{/each}
												</select>
											{:else}
												<span class="flex-1 text-xs text-on-surface-variant/60">Set Phrase project first to map locales</span>
											{/if}
											<button
												onclick={() => removeLanguage(project.id, locale.language)}
												class="text-xs text-error/70 hover:text-error transition-colors"
											>
												Remove
											</button>
										</div>
									{/each}
								</div>
							{/if}
						</div>
					</div>
				</div>
			{:else}
				<p class="text-sm text-on-surface-variant text-center py-4">No projects yet. Click "Add Project" to get started.</p>
			{/each}
		</div>
	</div>

	<!-- ─── Import ─── -->
	<div class="bg-surface-container-low rounded-[var(--radius-lg)] shadow-[var(--shadow-elevation-1)] overflow-hidden">
		<div class="px-6 py-4 border-b border-outline-variant/30">
			<h2 class="text-base font-semibold text-on-surface">Import Suggestions</h2>
			<p class="text-xs text-on-surface-variant mt-0.5">Upload a JSON file with translation suggestions for a specific project and language</p>
		</div>

		<div class="p-6 space-y-4">
			<div>
				<label for="import-file" class="text-sm font-medium text-on-surface mb-1.5 block">JSON File</label>
				<input
					id="import-file"
					type="file"
					accept=".json"
					onchange={handleFileSelect}
					class="w-full px-4 py-2.5 bg-surface-container-highest rounded-[var(--radius-md)] text-sm border border-outline-variant/50 outline-none file:mr-3 file:px-3 file:py-1 file:rounded-full file:border-0 file:text-xs file:font-medium file:bg-primary file:text-on-primary cursor-pointer"
				/>
				<p class="text-xs text-on-surface-variant mt-1">
					Name file as <code class="font-mono bg-surface-container-high px-1 rounded">project_language.json</code> to auto-fill fields.
					Expected format: <code class="font-mono bg-surface-container-high px-1 rounded">{"[{ key, en, current, issue, suggested }]"}</code>
				</p>
				{#if filenameWarning}
					<p class="text-xs text-[var(--color-warning,#e8a317)] mt-1.5 flex items-center gap-1">
						<svg class="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="currentColor">
							<path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z" />
						</svg>
						{filenameWarning}
					</p>
				{/if}
			</div>

			<div class="grid grid-cols-2 gap-4">
				<div>
					<label for="import-project" class="text-sm font-medium text-on-surface mb-1.5 block">Project</label>
					<select
						id="import-project"
						bind:value={importProject}
						class="w-full px-4 py-2.5 bg-surface-container-highest rounded-[var(--radius-md)] text-sm border border-outline-variant/50 outline-none focus:border-primary cursor-pointer"
					>
						<option value="">Select project</option>
						{#each data.projects as project}
							<option value={project.id}>{project.name}</option>
						{/each}
					</select>
				</div>
				<div>
					<label for="import-language" class="text-sm font-medium text-on-surface mb-1.5 block">Language</label>
					<select
						id="import-language"
						bind:value={importLanguage}
						disabled={!importProject}
						class="w-full px-4 py-2.5 bg-surface-container-highest rounded-[var(--radius-md)] text-sm border border-outline-variant/50 outline-none focus:border-primary cursor-pointer disabled:opacity-50"
					>
						<option value="">Select language</option>
						{#each importProjectLocales as locale}
							<option value={locale.language}>{locale.language.toUpperCase()}</option>
						{/each}
						{#if importLanguage && !importProjectLocales.some((l: { language: string }) => l.language === importLanguage)}
							<option value={importLanguage}>{importLanguage.toUpperCase()} (new)</option>
						{/if}
					</select>
				</div>
			</div>

			<button
				onclick={handleImport}
				disabled={!importProject || !importLanguage || !importFile || importing}
				class="px-5 py-2.5 rounded-[var(--radius-full)] text-sm font-medium bg-primary text-on-primary hover:bg-primary-hover shadow-[var(--shadow-elevation-1)] transition-all disabled:opacity-50"
			>
				{importing ? 'Importing...' : 'Import'}
			</button>
		</div>
	</div>

	<!-- ─── Data Management ─── -->
	<div class="bg-surface-container-low rounded-[var(--radius-lg)] shadow-[var(--shadow-elevation-1)] overflow-hidden">
		<div class="px-6 py-4 border-b border-outline-variant/30">
			<h2 class="text-base font-semibold text-on-surface">Data Management</h2>
		</div>
		<div class="p-6 space-y-6">
			<div class="flex items-center justify-between gap-4">
				<div>
					<p class="text-sm font-medium text-on-surface">Download Snapshot</p>
					<p class="text-xs text-on-surface-variant mt-0.5">
						Download a SQL dump of the full database. Restore locally with
						<code class="font-mono bg-surface-container-high px-1 py-0.5 rounded-[var(--radius-xs)]">wrangler d1 execute phrase-corrector-db --local --file=…</code>.
						Includes the Phrase API token — treat the file as a secret.
					</p>
				</div>
				<a
					href="/api/export"
					download
					class="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--radius-full)] text-sm font-medium bg-primary text-on-primary hover:shadow-[var(--shadow-elevation-1)] transition-all"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
						<path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z" />
					</svg>
					Download
				</a>
			</div>

			<div class="flex items-center justify-between gap-4 pt-6 border-t border-outline-variant/30">
				<div>
					<p class="text-sm font-medium text-on-surface">Reset All Statuses</p>
					<p class="text-xs text-on-surface-variant mt-0.5">Set all suggestions back to pending and clear sync data</p>
				</div>
				<button
					onclick={resetStatuses}
					class="shrink-0 px-4 py-2 rounded-[var(--radius-full)] text-sm font-medium bg-error-container text-on-error-container hover:shadow-[var(--shadow-elevation-1)] transition-all"
				>
					Reset
				</button>
			</div>

			<div class="pt-6 border-t border-outline-variant/30 space-y-3">
				<div>
					<p class="text-sm font-medium text-on-surface">Clear Suggestions</p>
					<p class="text-xs text-on-surface-variant mt-0.5">
						Permanently delete all suggestion rows for a project (and optionally one language).
						Project and locale configuration are kept so you can re-import.
					</p>
				</div>
				<div class="flex flex-wrap items-end gap-3">
					<div class="flex-1 min-w-[12rem]">
						<label for="clear-project" class="text-sm font-medium text-on-surface mb-1.5 block">Project</label>
						<select
							id="clear-project"
							bind:value={clearProject}
							class="w-full px-4 py-2.5 bg-surface-container-highest rounded-[var(--radius-md)] text-sm border border-outline-variant/50 outline-none focus:border-primary cursor-pointer"
						>
							<option value="">Select project</option>
							{#each data.projects as project}
								<option value={project.id}>{project.name}</option>
							{/each}
						</select>
					</div>
					<div class="flex-1 min-w-[12rem]">
						<label for="clear-language" class="text-sm font-medium text-on-surface mb-1.5 block">Language</label>
						<select
							id="clear-language"
							bind:value={clearLanguage}
							disabled={!clearProject}
							class="w-full px-4 py-2.5 bg-surface-container-highest rounded-[var(--radius-md)] text-sm border border-outline-variant/50 outline-none focus:border-primary cursor-pointer disabled:opacity-50"
						>
							<option value="">All languages</option>
							{#each clearProjectLocales as locale}
								<option value={locale.language}>{locale.language.toUpperCase()}</option>
							{/each}
						</select>
					</div>
					<button
						onclick={handleClearSuggestions}
						disabled={!clearProject || clearing}
						class="shrink-0 px-4 py-2.5 rounded-[var(--radius-full)] text-sm font-medium bg-error-container text-on-error-container hover:shadow-[var(--shadow-elevation-1)] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
					>
						{clearing ? 'Clearing…' : 'Clear'}
					</button>
				</div>
			</div>
		</div>
	</div>
</div>
