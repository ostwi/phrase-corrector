export type SuggestionStatus = 'pending' | 'accepted' | 'declined';

export interface Suggestion {
	id: number;
	project: string;
	language: string;
	key: string;
	en: string;
	current_target: string;
	issue: string;
	suggested_target: string;
	status: SuggestionStatus;
	final_target: string | null;
	edited_at: string | null;
	synced_at: string | null;
	phrase_key_id: string | null;
	phrase_translation_id: string | null;
	created_at: string;
}

export interface SuggestionFilters {
	project?: string;
	language?: string;
	status?: SuggestionStatus | 'all';
	search?: string;
	page?: number;
	per_page?: number;
	synced?: 'yes' | 'no' | 'all';
}

export interface DashboardStats {
	total: number;
	pending: number;
	accepted: number;
	declined: number;
	synced: number;
}

export interface SuggestionImport {
	key: string;
	en: string;
	current: string;
	issue: string;
	suggested: string;
}

export interface SyncResult {
	total: number;
	synced: number;
	skipped: number;
	errors: { key: string; error: string }[];
	aborted?: boolean;
}

export interface Project {
	id: string;
	name: string;
	phrase_project_id: string | null;
	created_at: string;
}

export interface ProjectLocale {
	project_id: string;
	language: string;
	phrase_locale_id: string | null;
}

export interface ProjectWithLocales extends Project {
	locales: ProjectLocale[];
}

export type PushSource = 'suggested_target' | 'final_target' | 'current_target' | 'en';

export interface PushItem {
	language: string;
	key: string;
}

export interface PushRequest {
	project: string;
	source: PushSource;
	items: PushItem[];
}

export interface PhraseKeySummary {
	id: string;
	name: string;
}

export interface PhraseKeySearchResult {
	phrase_project_id: string;
	keys: PhraseKeySummary[];
}

export interface PhraseTranslationsByLocale {
	phrase_key: PhraseKeySummary | null;
	translations: Record<string, { id: string; content: string } | null>;
}

export interface LocalSuggestionByLocale {
	language: string;
	suggestion: Suggestion | null;
}

export interface KeyRowData {
	key: string;
	phrase_key: PhraseKeySummary | null;
	phrase: Record<string, { id: string; content: string } | null>;
	local: Record<string, Suggestion | null>;
}
