import { existsSync } from "node:fs"

// The integration tests use the same secrets as the server (database address, encryption key for
// authenticator secrets), from .env.local. They always use the throwaway database "devevent_e2e".
if (existsSync(".env.local")) process.loadEnvFile(".env.local")
process.env.MONGODB_DB = "devevent_e2e"
