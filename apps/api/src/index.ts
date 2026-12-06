import {createApp} from "./app.js";
import {connectDatabase,disconnectDatabase} from "./config/database.js";
import {env} from "./config/env.js";
import {logger} from "./config/logger.js";
async function main(){await connectDatabase();const server=createApp().listen(env.API_PORT,()=>logger.info({port:env.API_PORT},"PolicyFlow API listening"));const shutdown=async(signal:string)=>{logger.info({signal},"Shutting down");server.close(async()=>{await disconnectDatabase();process.exit(0);});setTimeout(()=>process.exit(1),10000).unref();};process.on("SIGTERM",()=>void shutdown("SIGTERM"));process.on("SIGINT",()=>void shutdown("SIGINT"));}
main().catch(error=>{logger.fatal({err:error},"API startup failed");process.exit(1);});
