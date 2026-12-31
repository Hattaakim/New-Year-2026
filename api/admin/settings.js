import { adminSettingsHandler } from '../../server/http.js';

export default async function handler(req, res) {
  return adminSettingsHandler(req, res);
}
