// Restricted dispatcher: only the exact method + path pairs in server/utils/gateway.ts are forwarded.
export default defineEventHandler((event) => forward(event))
