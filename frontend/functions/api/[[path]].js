import { handle } from '../../edge/api.js';
export function onRequest(context) { return handle(context.request, context.env, context); }
