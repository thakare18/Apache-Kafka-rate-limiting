# AWS Lambda with Node.js — Revise and Practice

Practical notes and commented examples to understand serverless computing, compare it with a traditional server, and prepare for backend interviews.

## Run the practical example

Requirements: Node.js 22 or newer. The local example needs no AWS account, npm packages or Docker.

1. Create an empty practice folder on your computer.
2. Create a file named `index.mjs`.
3. Copy the complete code from **Section 6** into that file.
4. Open PowerShell in the practice folder and run:

```powershell
# Enable the local example and its checks.
$env:RUN_LOCAL_DEMO = '1'

# Run the JavaScript file.
node index.mjs

# Remove the local-demo setting when finished.
Remove-Item Env:\RUN_LOCAL_DEMO
```

The output includes:

```json
{
  "message": "Hello, Prathamesh!",
  "requestId": "local-demo-001"
}
```

At the end, you should see:

```text
All local practice checks passed.
```

Only this README needs to be uploaded to GitHub. Creating `index.mjs` is an optional local practice step; its complete code is included below.

## What this README contains

| Section | Purpose |
|---|---|
| Serverless basics | Understand what the cloud provider manages |
| Architecture comparison | Compare a traditional server, a monolith and serverless |
| Lambda request flow | Follow a request from the client to the handler |
| Complete Node.js example | Read, run and change a working handler |
| Code explanation | Understand the important lines |
| AWS setup | Test the same function in the AWS console |
| Troubleshooting | Understand common errors |
| Practice and interview questions | Revise the topic and check your understanding |

All explanations and code comments use simple English. The source code and commands are included in this file.

## 1. What is serverless?

Serverless means running application code without managing the underlying servers yourself.

Servers still exist. The cloud provider handles much of the machine setup, maintenance and capacity management. You still manage your code, dependencies, permissions and application data.

For example, when a user uploads an image, a function can run to create a smaller version. You do not need to keep your own application server running just to wait for that upload.

Serverless does not mean unlimited capacity, zero cost or zero responsibility.

## 2. Traditional server versus serverless

A typical Node.js server starts a process and listens for requests:

```text
Client -> Running HTTP server -> Application code -> Database
```

For example, an Express application might call `app.listen(3000)`. If you host it on a virtual machine, you also make decisions about the machine, process restarts, networking and scaling. Managed hosting can handle some of that work.

A Lambda event handler works differently:

```text
Client -> API Gateway or Function URL -> Lambda handler -> Response
```

| Topic | Application on a virtual machine | Lambda event handler |
|---|---|---|
| Starting the application | Start a server process | Deploy a handler and configure how it is called |
| Receiving requests | The running server listens on a port | An integration passes an event to the handler |
| Capacity | Configure machines and scaling | AWS manages execution capacity within configured limits |
| Idle periods | A provisioned machine can remain running | On-demand execution does not require your own continuously running application server |
| Maintenance | Depends on the hosting arrangement | AWS manages the underlying Lambda infrastructure |
| Application work | Manage code, data and access rules | Still manage code, data and access rules |

## 3. Is serverless the opposite of a monolith?

No. These words describe different decisions.

A **monolith** groups application features into one application or deployment. **Serverless** describes how infrastructure is operated.

A monolith can run on serverless infrastructure. A set of small services can run on virtual machines.

| Term | The question it answers |
|---|---|
| Monolith | How is the application organised and deployed? |
| Microservices | Are features split into separately deployed services? |
| Serverless | Who manages the underlying servers and execution capacity? |

Choose an approach based on the workload, team, cost and operational needs. One approach is not automatically faster or cheaper in every situation.

## 4. What is AWS Lambda?

AWS Lambda runs code in response to invocations and events. In this example, the code is an exported Node.js function.

| Term | Meaning in this example |
|---|---|
| Function | The deployed code that handles a task |
| Runtime | The environment that runs the code, such as Node.js |
| Handler | The exported function Lambda calls |
| Event | The input passed to the handler |
| Context | Information about the current invocation |
| Trigger | An integration or event that causes the function to run |
| Execution role | Permissions the function uses to access AWS resources |
| Timeout | The configured time allowed for execution |
| Concurrency | Execution capacity for work happening at the same time |

This README uses the event-and-handler programming model. Current AWS documentation also calls these Lambda Event Functions. It does not cover Lambda Web Functions or MicroVMs.

## 5. Follow an HTTP request

```text
1. A client calls GET /hello?name=Prathamesh.
2. API Gateway or a Function URL receives the request.
3. The integration creates an event with the request details.
4. Lambda calls handler(event, context).
5. The handler checks the method, path and input.
6. The handler returns an HTTP-compatible response.
7. The integration sends the response to the client.
```

The event format depends on the trigger. This example expects an **HTTP API v2 or Function URL event**. An S3 event or an API Gateway REST API event has a different structure.

Example input for the Lambda console:

```json
{
  "version": "2.0",
  "rawPath": "/hello",
  "rawQueryString": "name=Prathamesh",
  "requestContext": {
    "http": {
      "method": "GET",
      "path": "/hello"
    }
  },
  "queryStringParameters": {
    "name": "Prathamesh"
  },
  "isBase64Encoded": false
}
```

## 6. Complete commented Node.js example

Copy this entire block into `index.mjs` for local practice or Lambda deployment.

The handler runs when Lambda invokes it. The local-demo block runs only when `RUN_LOCAL_DEMO` is set to `1`. Leave that setting unset in AWS.

<!-- runnable-lambda-start -->
```js
import assert from 'node:assert/strict';

// This file contains the function AWS Lambda calls for each HTTP event.
// It does not start an Express server or listen on a port.

// Keep response formatting in one place so success and error replies match.
function jsonResponse(statusCode, data, extraHeaders = {}) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json; charset=utf-8', ...extraHeaders },
    // The HTTP integration expects the response body to be a string.
    body: JSON.stringify(data),
  };
}

// 'event' contains the incoming request. 'context' contains invocation details.
// This example expects an HTTP API v2 / Lambda Function URL event.
export async function handler(event = {}, context = {}) {
  const method = event.requestContext?.http?.method;
  const path = event.rawPath;

  if (method !== 'GET') {
    return jsonResponse(405, { error: 'Use GET for this example.' }, { allow: 'GET' });
  }

  if (path !== '/hello') {
    return jsonResponse(404, { error: 'Route not found. Try /hello.' });
  }

  // /hello?name=Prathamesh supplies the name through the query string.
  // Missing names get a default. Explicitly blank or oversized names are rejected.
  const suppliedName = event.queryStringParameters?.name;
  if (suppliedName !== undefined && suppliedName !== null && typeof suppliedName !== 'string') {
    return jsonResponse(400, { error: 'Name must be text.' });
  }
  const name = suppliedName == null ? 'Developer' : suppliedName.trim();
  if (name.length === 0 || name.length > 80) {
    return jsonResponse(400, { error: 'Name must contain between 1 and 80 characters.' });
  }

  // Log only useful request details. Avoid logging passwords, tokens or personal data.
  console.log(JSON.stringify({
    message: 'Greeting handled',
    requestId: context.awsRequestId ?? 'local-practice',
    method,
    path,
  }));

  return jsonResponse(200, {
    message: `Hello, ${name}!`,
    requestId: context.awsRequestId ?? 'local-practice',
  });
}

// This block runs only when you enable local practice.
// Do not set RUN_LOCAL_DEMO on your AWS Lambda function.
if (process.env.RUN_LOCAL_DEMO === '1') {
  const makeEvent = (name) => ({
    version: '2.0',
    rawPath: '/hello',
    requestContext: { http: { method: 'GET', path: '/hello' } },
    queryStringParameters: name === undefined ? undefined : { name },
  });

  const response = await handler(makeEvent('Prathamesh'), {
    awsRequestId: 'local-demo-001',
  });
  console.log('Response:', JSON.stringify(response, null, 2));

  // Check actual behaviour: success, defaults, whitespace and invalid input.
  assert.equal(response.statusCode, 200);
  assert.equal(JSON.parse(response.body).message, 'Hello, Prathamesh!');
  assert.equal(JSON.parse(response.body).requestId, 'local-demo-001');
  assert.equal(JSON.parse((await handler(makeEvent())).body).message, 'Hello, Developer!');
  assert.equal(JSON.parse((await handler(makeEvent('  Sam  '))).body).message, 'Hello, Sam!');
  for (const invalid of ['', '   ', 'x'.repeat(81), ['unexpected']]) {
    assert.equal((await handler(makeEvent(invalid))).statusCode, 400);
  }
  const postEvent = makeEvent();
  postEvent.requestContext.http.method = 'POST';
  assert.equal((await handler(postEvent)).statusCode, 405);
  assert.equal((await handler({ ...makeEvent(), rawPath: '/other' })).statusCode, 404);
  assert.equal((await handler()).statusCode, 405);
  console.log('All local practice checks passed.');
}
```
<!-- runnable-lambda-end -->

## 7. Understand the code

| Code | Purpose |
|---|---|
| `export async function handler(...)` | Defines the function Lambda can call |
| `event.requestContext?.http?.method` | Reads the HTTP method without failing when optional fields are missing |
| `event.rawPath` | Reads the requested route |
| `event.queryStringParameters?.name` | Reads the name from the query string |
| `context.awsRequestId` | Identifies the current invocation |
| `name.trim()` | Removes spaces from the beginning and end of the name |
| `statusCode` | Sets the HTTP result |
| `JSON.stringify()` | Converts the response data into a JSON string |
| `console.log()` | Writes useful information to the logs |
| `process.env.RUN_LOCAL_DEMO` | Controls whether the local practice block runs |
| `assert.equal()` | Stops the practice run if a result is different from what was expected |

The example handles these cases:

| Input | Result |
|---|---|
| GET `/hello?name=Prathamesh` | 200 with a greeting |
| GET `/hello` without a name | 200 with the default name, Developer |
| A name with spaces around it | Spaces are removed |
| An empty or whitespace-only name | 400 |
| A name longer than 80 characters | 400 |
| A name with the wrong value type | 400 |
| POST instead of GET | 405 |
| A different route | 404 |
| An event without HTTP request fields | 405 instead of a property-access crash |

This handler does not use `app.listen()`. It returns a response to the calling integration.

## 8. Test the function in AWS

These are optional manual steps. Running the local example does not create AWS resources. Cloud usage can incur charges.

1. Open the AWS Lambda console and create a function using the event-handler model.
2. Choose a currently supported Node.js runtime, such as Node.js 22 or 24 if available.
3. Create or select an execution role. This greeting example needs no database access; logging permissions are useful.
4. Put the code from Section 6 into `index.mjs`.
5. Set the handler to `index.handler`.
6. Leave `RUN_LOCAL_DEMO` unset in the function's environment variables.
7. Deploy the code.
8. Create a test event using the JSON from Section 5.
9. Run the test and inspect the response and logs.

In `index.handler`, `index` is the file name without its extension and `handler` is the exported function name.

### Optional ZIP upload

If you created `index.mjs` locally, you can package it in PowerShell:

```powershell
Compress-Archive -LiteralPath '.\index.mjs' -DestinationPath '.\lambda-greeting.zip' -Force
```

The ZIP must contain `index.mjs` at its root. If you add external packages later, package those dependencies too.

## 9. Call the function through HTTP

Use either a Function URL or API Gateway for your first experiment.

### Function URL

Create a Function URL from the function configuration and choose its authentication model.

| Auth type | Meaning |
|---|---|
| `AWS_IAM` | The caller needs an authorised, signed request |
| `NONE` | Unauthenticated calls are possible when the resource policy also allows them |

For a short public greeting demo, configure `NONE` and its required public permissions in the console. Do not put private data or privileged operations in an unauthenticated demo.

After configuration, use your own generated URL:

```powershell
# Replace the placeholder with your public demo Function URL.
$functionUrl = 'https://YOUR-URL-ID.lambda-url.YOUR-REGION.on.aws'
Invoke-RestMethod -Uri "$functionUrl/hello?name=Prathamesh" -Method Get
```

Being logged into the AWS console does not make a normal browser request an authenticated IAM request.

AWS documents both `lambda:InvokeFunctionUrl` and `lambda:InvokeFunction` permissions for new Function URLs. The auth setting and the resource policy must agree.

### API Gateway HTTP API

Create an HTTP API with a `GET /hello` route and connect it to the function. Use the v2 payload format expected by this handler. Configure invocation permissions and the API stage, then call the route's invoke URL.

API Gateway provides more API-management features. A Function URL is a smaller starting point for a simple function. Both still need suitable validation and access controls.

## 10. Cold starts and warm invocations

A **cold start** happens when AWS needs to prepare a new execution environment. Runtime startup and code initialization add work before the request is handled.

A **warm invocation** can reuse an available environment and avoid some startup work.

| Point | What to remember |
|---|---|
| Every request is not a cold start | An existing environment may be reused |
| Large dependencies can add startup work | Include only what the function needs |
| Reusable clients can be initialized outside the handler | Reuse can reduce repeated setup |
| Reuse is not guaranteed | Do not rely on one particular environment |
| Global variables are not a database | Store durable data in a suitable external service |

Provisioned concurrency can help with startup latency for suitable workloads, but it has its own cost and configuration.

## 11. Scaling and cost

Lambda manages execution capacity, but scaling is subject to limits and configuration. A database or third-party API can become a bottleneck even when the function scales.

Serverless is often useful for irregular traffic, event processing and short tasks. It is not always the cheapest choice for every workload.

Consider:

- Request volume and execution duration.
- Memory and other configured resources.
- Logs, storage, networking and other AWS services.
- Database connections and downstream service limits.
- Startup latency and the workload's response-time needs.

Check current AWS pricing and limits before deploying a real application.

## 12. Logs and troubleshooting

With the required execution-role permissions, Lambda logs can appear in CloudWatch Logs. Use the request ID to find the logs for a particular invocation.

| Problem | What to check |
|---|---|
| Handler not found | File name, exported function and handler setting |
| Module import error | File format and packaged dependencies |
| 403 from a Function URL | Authentication, signed requests and invocation permissions |
| 404 from this example | The path should be `/hello` |
| 405 from this example | Use GET and the expected HTTP event format |
| 400 from this example | Check the name's value, type and length |
| Timeout | Check slow dependencies, connections and the configured timeout |
| Browser CORS error | Check the integration's allowed browser origins |
| Data disappears between invocations | Do not depend on in-memory data as permanent storage |

CORS controls browser response access. It does not replace authentication or authorisation.

## Local checks

The code includes checks for successful responses, the default name, whitespace, invalid input, wrong routes, wrong methods and missing HTTP fields.

Run the command under **Run the practical example**. A failed assertion stops the run; a successful run ends with `All local practice checks passed.`

These checks validate the handler's behaviour. They do not test real AWS permissions, scaling, HTTP integration or cold starts.

Verification: the embedded example and its local checks passed using Node.js 22.17.1. No cloud resources were deployed.

## Interview revision

**What is serverless?** A way to run code while the cloud provider manages the underlying servers and execution infrastructure.

**What is a handler?** The exported function called by the Lambda runtime.

**What is the difference between event and context?** The event carries input. Context describes the current invocation.

**Are monolith and serverless opposites?** No. One describes application organisation; the other describes infrastructure management.

**Can Lambda use a database?** Yes. Configure connectivity, credentials and permissions, and plan how connections behave when execution scales.

**Can events be retried?** Some integrations retry. Make write operations idempotent where needed, so repeated processing does not create duplicate side effects.

**When would you use a normal server?** When a continuously running process, specialised infrastructure or a different cost model suits the workload better.

## Practice checklist

- [ ] Run the local example.
- [ ] Change the name and inspect the response.
- [ ] Try an empty name, another route and POST.
- [ ] Explain why this handler does not call `app.listen()`.
- [ ] Explain execution-role permissions versus invocation permissions.
- [ ] Explain cold starts without claiming they happen on every request.
- [ ] If you deploy manually, inspect the real response and logs.
- [ ] Remove optional demo resources when finished and review any resources that may still incur charges.
