import { adminVerifyHandler } from '../../server/http.js';

export default async function handler(req, res) {
  return adminVerifyHandler(req, res);
}
