import { getMongoDBConnection } from "./utils/mongodb-connector";
import { getRedisConnection } from "./utils/redis-connector";
import schema from "./graphql/schemasMap";
import { getLoadedEnvVariables } from "./utils/env-loader";
import { createYoga } from "graphql-yoga";
import { App } from "uWebSockets.js";
import { useGraphQlJit } from '@envelop/graphql-jit'
import { useParserCache } from "@envelop/parser-cache";
import { useResponseCache, UseResponseCacheParameter } from 'yoga-response-cache-custom/dist'
import { createRedisCache } from '@envelop/response-cache-redis'
import { getUserInfoFromRequest, initializeSessionStore, logoutSession } from "./middlewares/auth";
import { corsRequestHandler } from "./middlewares/cors";
import { ServerContext, UserContext } from "./types/yoga-context";
import { initializeWebPush } from "./notifications/web-push";
import { queryNames } from "./consts/query-names";
import _ from "lodash";
import { isCacheWriteLocked } from "./cache/lock";
require('dotenv').config({ path: ".env" });




const app = App({});

// uWebSockets server created. Do any initialization required in the handler
// Create GraphQL HTTP server
// IMPORTANT: ENVIRONMENT VARIABLES ONLY ARE AVAILABLE HERE AND ON onServerListen
initializeWebPush();
const redis = getRedisConnection().connection;
const cache = createRedisCache({ redis }) as UseResponseCacheParameter["cache"]
initializeSessionStore();

const yoga = createYoga<ServerContext, UserContext>({
  schema,
  context: async ({ req, res, request, params }) => {
    // Context factory gets called for every request
    const [sid, user] = await getUserInfoFromRequest(request, params);
    return {
      req,
      res,
      user: user!,// After login the user is not null
      mongoDBConnection: getMongoDBConnection(),
      redisConnection: getRedisConnection(),
      sid: sid!, // After login the session id is not null
      logout: logoutSession,
      cache
    }
  },
  cors: corsRequestHandler,
  graphiql: true,
  plugins: [
    useGraphQlJit(),
    useParserCache(),
    useResponseCache({
      // cache based on the authorization header
      session: request => {
        return request.headers.get('authorization')
      },
      shouldCacheResult: async ({ result }) => {
        // If cache writes are locked, don't cache
        const isWriteLocked = await isCacheWriteLocked();
        if (isWriteLocked) {
          return false;
        }


        const data = result?.data as any;
        // Check that result is not an error
        const hasOkValue = !_.isEmpty(result?.data) && _.isEmpty(result?.errors);
        // Check only fields in data
        const fieldsAvailable = queryNames.filter(field => field in (data ?? {}));
        // Check value is not empty
        const isValidValue = fieldsAvailable.every(query => !_.isEmpty(data?.[query]));

        return hasOkValue && isValidValue
      },
      cache
    })
  ]
})
app.any("/graphql", yoga);

const port = Number(process.env.http_port) || 3000;
app.listen(port, (listenSocket) => {
  if (listenSocket) {
    // MongoDB Connection
    const { HTTPS_PORT } = getLoadedEnvVariables();

    console.log(`GraphQL server running on port ${HTTPS_PORT}`);
  }
});