import type { Component } from "@tintelix/schema";
import appServer from "./app-server.json";
import cache from "./cache.json";
import cdn from "./cdn.json";
import circuitBreaker from "./circuit-breaker.json";
import database from "./database.json";
import loadBalancer from "./load-balancer.json";
import messageBroker from "./message-broker.json";
import serviceRegistry from "./service-registry.json";
import users from "./users.json";

export const components = [users, loadBalancer, appServer, cache, cdn, database, serviceRegistry, messageBroker, circuitBreaker] as Component[];
