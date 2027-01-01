///////////////////////////////////////////////
// Not for the Worker, only for Bun scripts  //
///////////////////////////////////////////////

declare global {
	namespace NodeJS {
		interface ProcessEnv {
			readonly TEST_S3?: string
		}
	}
}

export {}
