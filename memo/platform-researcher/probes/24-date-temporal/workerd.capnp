using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (services = [(name = "main", worker = .mainWorker)], sockets = [(name = "http", address = "127.0.0.1:18787", http = (), service = "main")]);
const mainWorker :Workerd.Worker = (modules = [(name = "w", esModule = embed "workerd-worker.js")], compatibilityDate = "2026-12-01");
