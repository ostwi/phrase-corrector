export function getDB(platform: App.Platform | undefined): D1Database {
	if (!platform?.env?.DB) {
		throw new Error(
			'D1 binding "DB" is not available. Check wrangler.toml and that the dev server was started with the platform proxy enabled.'
		);
	}
	return platform.env.DB;
}
