import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { createPhraseClient } from '$lib/server/phrase.js';
import { getProject, getProjectLocales } from '$lib/server/queries.js';
import type { PhraseTranslationsByLocale } from '$lib/types.js';

const DELAY_BETWEEN_CALLS_MS = 150;

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export const GET: RequestHandler = async ({ url, platform }) => {
	const db = await getDB(platform);

	const projectId = url.searchParams.get('project_id');
	const keyName = url.searchParams.get('key');

	if (!projectId || !keyName) {
		throw error(400, 'project_id and key query params required');
	}

	const project = await getProject(db, projectId);
	if (!project) throw error(404, `Project "${projectId}" not found`);
	if (!project.phrase_project_id) {
		throw error(400, `Phrase project ID not configured for "${projectId}". Set it in Settings.`);
	}

	const client = await createPhraseClient(db);
	if (!client) throw error(400, 'API token not configured');

	const locales = await getProjectLocales(db, projectId);
	const configuredLocales = locales.filter((l) => l.phrase_locale_id);

	try {
		const phraseKey = await client.findKey(project.phrase_project_id, keyName);
		if (!phraseKey) {
			return json({
				phrase_key: null,
				translations: {}
			} satisfies PhraseTranslationsByLocale);
		}

		const translations: PhraseTranslationsByLocale['translations'] = {};

		for (const locale of configuredLocales) {
			const t = await client.getTranslation(project.phrase_project_id, phraseKey.id, locale.phrase_locale_id!);
			translations[locale.language] = t ? { id: t.id, content: t.content } : null;
			await delay(DELAY_BETWEEN_CALLS_MS);
		}

		return json({
			phrase_key: { id: phraseKey.id, name: phraseKey.name },
			translations
		} satisfies PhraseTranslationsByLocale);
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Failed to fetch Phrase translations';
		throw error(502, message);
	}
};
