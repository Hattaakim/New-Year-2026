import { quotesHandler } from '../server/http.js';

export default async function handler(req, res) {
  return quotesHandler(req, res);
}
