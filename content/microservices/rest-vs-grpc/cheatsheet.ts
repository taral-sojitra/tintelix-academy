import type { Lesson } from "@tintelix/schema";

export const restGrpcCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "REST and JSON",
    text: ["Text, readable, callable from any browser or tool. The example call is {jsonBytes} bytes of JSON, and HTTP/1.1 needs {h1Conns} connections for {callsPerSec} calls a second. Best at the edge."],
  },
  {
    heading: "gRPC",
    text: ["Protobuf messages ({protoBytes} bytes for the same call) over HTTP/2: {h2Conns} connection for every call in flight, code generated from a .proto contract, deadlines passed down as grpc-timeout, streaming. Best between your own services."],
  },
  {
    heading: "Watch out",
    text: ["A layer 4 balancer pins each gRPC connection to one instance ({busiestPct} of calls on the busiest in the example). Balance per call with a layer 7 proxy, client-side balancing or a mesh. Browsers need gRPC-Web or a gateway."],
  },
];
