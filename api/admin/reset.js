import { adminResetHandler } from '../../server/http.js';

export default async function handler(req, res) {
  return adminResetHandler(req, res);
}
