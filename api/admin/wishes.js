import { adminDeleteWishesHandler } from '../../server/http.js';

export default async function handler(req, res) {
  return adminDeleteWishesHandler(req, res);
}
