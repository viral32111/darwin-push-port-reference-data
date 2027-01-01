import type { EnvironmentName, EnvironmentVariables } from "~/utilities/environment"

export enum Route {
	Index = "/",
	Reference = "/reference/",
	Schedule = "/schedule/"
}

export type RouteProps = {
	readonly url: URL
	readonly ipAddress: string
	readonly environmentName: EnvironmentName
}

export type RouteHandler = ExportedHandlerFetchHandler<EnvironmentVariables, unknown, RouteProps>
