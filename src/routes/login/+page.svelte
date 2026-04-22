<script lang="ts">
	let password = $state('');
	let error = $state('');
	let loading = $state(false);

	async function handleLogin(e: Event) {
		e.preventDefault();
		error = '';
		loading = true;

		try {
			const res = await fetch('/api/auth/login', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ password })
			});

			if (!res.ok) {
				error = 'Invalid password';
				return;
			}

			window.location.href = '/';
		} catch {
			error = 'Connection failed';
		} finally {
			loading = false;
		}
	}
</script>

<svelte:head>
	<title>Login — Phrase Corrector</title>
</svelte:head>

<div class="w-full max-w-sm">
	<div class="bg-surface-container-low rounded-[var(--radius-lg)] shadow-[var(--shadow-elevation-2)] p-8">
		<h1 class="text-2xl font-bold text-on-surface text-center mb-6">Phrase Corrector</h1>

		<form onsubmit={handleLogin}>
			<label class="block text-sm font-medium text-on-surface-variant mb-2" for="password">
				Password
			</label>
			<input
				id="password"
				type="password"
				bind:value={password}
				class="w-full px-4 py-2.5 rounded-[var(--radius-md)] bg-surface-container text-on-surface border border-outline-variant focus:border-primary focus:outline-none transition-colors"
				placeholder="Enter password"
				required
			/>

			{#if error}
				<p class="text-sm text-error mt-2">{error}</p>
			{/if}

			<button
				type="submit"
				disabled={loading}
				class="w-full mt-4 px-5 py-2.5 rounded-[var(--radius-full)] bg-primary text-on-primary text-sm font-medium shadow-[var(--shadow-elevation-1)] hover:shadow-[var(--shadow-elevation-2)] hover:bg-primary-hover active:scale-[0.98] transition-all disabled:opacity-50"
			>
				{loading ? 'Signing in...' : 'Sign in'}
			</button>
		</form>
	</div>
</div>
