import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { createPhraseClient } from '$lib/server/phrase.js';
import { getProject, getProjectLocales, getSuggestionsForKeys } from '$lib/server/queries.js';
import type { KeyRowData, Suggestion } from '$lib/types.js';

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

	const localByLang: Record<string, Suggestion | null> = {};
	for (const locale of locales) {
		localByLang[locale.language] = null;
	}
	const suggestions = await getSuggestionsForKeys(db, projectId, [keyName]);
	for (const s of suggestions) {
		localByLang[s.language] = s;
	}

	try {
		const phraseKey = await client.findKey(project.phrase_project_id, keyName);
		const phraseByLang: Record<string, { id: string; content: string } | null> = {};

		if (phraseKey) {
			for (const locale of configuredLocales) {
				const t = await client.getTranslation(project.phrase_project_id, phraseKey.id, locale.phrase_locale_id!);
				phraseByLang[locale.language] = t ? { id: t.id, content: t.content } : null;
				await delay(DELAY_BETWEEN_CALLS_MS);
			}
		} else {
			for (const locale of configuredLocales) {
				phraseByLang[locale.language] = null;
			}
		}

		return json({
			key: keyName,
			phrase_key: phraseKey ? { id: phraseKey.id, name: phraseKey.name } : null,
			phrase: phraseByLang,
			local: localByLang
		} satisfies KeyRowData);
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Failed to fetch row data';
		throw error(502, message);
	}
};
