<!-- Generated from src/server/rest/openapi.ts by `bun run docs:api`. Do not edit by hand. -->

# tasca REST API

*Deutsche Version: [API.de.md](API.de.md)*

Read and change teams, projects, project tasks and processes of tasca from scripts and other tools.

**Authentication.** Create an API key in tasca under *API keys* (user menu) and send it with every request, either as `Authorization: Bearer <key>` or as `X-API-Key: <key>`. A key acts as the user who created it, with that user's current role and team memberships: it can see and change exactly what the user can in the web interface. Keys can be revoked at any time and stop working while the user is deactivated.

**Rate limit.** Each API key may send a limited number of requests per minute, set by an administrator. Short bursts up to the limit are fine; the limit then refills continuously over the minute. Responses carry `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` (seconds until the full limit is available again). Above the limit, requests fail with `429 TOO_MANY_REQUESTS`; wait the number of seconds in `Retry-After` before sending the next one.

**Requests.** Request bodies are JSON (`Content-Type: application/json`). Unknown fields are rejected, so typos do not go unnoticed. Ids are positive integers, timestamps are ISO 8601 in UTC and calendar days (`dueDate`) are `YYYY-MM-DD`.

**Responses.** Successful responses wrap the result in `data` (lists, too). `DELETE` returns `204 No Content`. Errors return `{ "error": { "code", "message", "issues"? } }` with a matching HTTP status.

## Contents

- [Getting started](#getting-started)
- [Conventions](#conventions)
- [Errors](#errors)
- [Account](#account)
- [Teams](#teams)
- [Projects](#projects)
- [Project tasks](#project-tasks)
- [Time entries](#time-entries)
- [Project statuses](#project-statuses)
- [Processes](#processes)
- [Recurring processes](#recurring-processes)
- [Objects](#objects)

## Getting started

### Base URL

All endpoints live below `/api/v1` of your tasca instance, e.g. `https://tasca.example.com/api/v1`. The OpenAPI 3.1 document is served at `/api/v1/openapi.json` (no key needed; `?lang=de` returns it in German); import it into Postman, Insomnia or a client generator. Signed-in users find this documentation with their instance's URLs in tasca under *API keys → API documentation*.

### Creating an API key

1. Sign in to tasca and open the user menu (bottom left) → **API keys**.
2. Click **New API key**, enter a name (e.g. the script that uses it) and choose when it expires (30 days, 90 days, 1 year or never).
3. Copy the key. It is shown only once; tasca stores just a hash of it.

Keys can be revoked on the same page at any time. A user can hold up to 25 keys. Keys cannot create or manage other keys.

### Quick start: create a task in a project

```bash
export TASCA_API_KEY="tasca_…"
```

1. Find the team the project belongs to:

```bash
curl "https://tasca.example.com/api/v1/teams" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

2. Find the project in that team:

```bash
curl "https://tasca.example.com/api/v1/teams/3/projects" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

3. Create the task. Only `title` is required:

```bash
curl -X POST "https://tasca.example.com/api/v1/projects/12/tasks" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Order moving boxes",
    "description": "60 boxes, delivered to the 2nd floor.",
    "assigneeId": 4,
    "dueDate": "2027-02-15"
  }'
```

## Conventions

- Successful responses wrap the result in `data`, lists too. `DELETE` returns `204 No Content`.
- Request bodies are JSON with `Content-Type: application/json`. Unknown fields are rejected with `400`.
- Ids are positive integers. Timestamps are ISO 8601 in UTC; calendar days (`dueDate`) are `YYYY-MM-DD`.
- `PATCH` changes only the fields that are sent; `null` clears an optional field.
- Process lists are paginated: pass `nextCursor` as `cursor` for the next page; it is `null` on the last page.
- Team permissions are the same as in the web interface. Completed projects and processes are read-only until they are reopened (`409`).
- The language of the default project statuses follows the `Accept-Language` header (English or German).

## Errors

Errors use the HTTP status codes below and always have the same body. Validation errors list every problem in `issues`.

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | A field, query parameter or the body is invalid. `issues` lists every problem with its path. |
| 400 | `INVALID_JSON / BAD_REQUEST` | The body is not valid JSON, or a referenced object (status, assignee, …) is not valid for this resource. |
| 401 | `UNAUTHORIZED` | No API key was sent, or it is unknown, revoked or expired. |
| 403 | `FORBIDDEN` | You are not a member of the team the resource belongs to, or your team role is too low. |
| 404 | `NOT_FOUND` | The endpoint or the resource does not exist. |
| 405 | `METHOD_NOT_ALLOWED` | The endpoint exists but not with this method; see the `Allow` header. |
| 409 | `CONFLICT` | The resource's state does not allow the change, e.g. the project is completed or not all tasks are done yet. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | A body was sent without `Content-Type: application/json`. |
| 429 | `TOO_MANY_REQUESTS` | The API key sent more requests than the rate limit allows; see the `Retry-After` header. |

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request failed validation.",
    "issues": [
      {
        "path": "body.title",
        "message": "String must contain at least 1 character(s)"
      }
    ]
  }
}
```

## Account

The user the API key belongs to.

### Get the current user

`GET /me`

Returns the user the API key belongs to. Handy to check that a key works.

**Response** `200 OK` — [`Me`](#me). The user. Possible errors: 401, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/me" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 4,
    "userName": "j.doe",
    "displayName": "Jane Doe",
    "role": "USER"
  }
}
```

## Teams

Teams the user is a member of. Every other resource belongs to exactly one team.

### List your teams

`GET /teams`

All teams you are a member of, including your personal area.

**Response** `200 OK` — list of [`Team`](#team). The teams. Possible errors: 401, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/teams" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 3,
      "name": "IT",
      "description": "Workplace and infrastructure",
      "personal": false,
      "createdAt": "2026-01-10T12:00:00.000Z",
      "memberCount": 6,
      "role": "MEMBER"
    }
  ]
}
```

### Get a team

`GET /teams/{teamId}`

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `teamId` | path | `integer` | yes | Id of the team. |

**Response** `200 OK` — [`Team`](#team). The team. Possible errors: 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/teams/3" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 3,
    "name": "IT",
    "description": "Workplace and infrastructure",
    "personal": false,
    "createdAt": "2026-01-10T12:00:00.000Z",
    "memberCount": 6,
    "role": "MEMBER"
  }
}
```

### List the members of a team

`GET /teams/{teamId}/members`

Use the user ids as `assigneeId` when creating or updating project tasks.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `teamId` | path | `integer` | yes | Id of the team. |

**Response** `200 OK` — list of [`TeamMember`](#teammember). The members. Possible errors: 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/teams/3/members" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "user": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "role": "OWNER",
      "joinedAt": "2026-01-10T12:00:00.000Z"
    }
  ]
}
```

## Projects

Projects with free-form tasks. Changes to tasks and statuses are only possible while the project is open.

### List the projects of a team

`GET /teams/{teamId}/projects`

By default only open projects, ordered by id.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `teamId` | path | `integer` | yes | Id of the team. |
| `includeCompleted` | query | `boolean` | no | Also return completed projects. — default: false |

**Response** `200 OK` — list of [`Project`](#project). The projects. Possible errors: 400, 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/teams/3/projects" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 12,
      "teamId": 3,
      "name": "Office move",
      "description": "Move to the new building in March.",
      "status": "OPEN",
      "createdById": 4,
      "progress": {
        "total": 8,
        "completed": 3
      }
    }
  ]
}
```

### Create a project

`POST /teams/{teamId}/projects`

The project starts with the default statuses "Open", "In progress" and "Done" (named in the language of the `Accept-Language` header, English or German). With a `templateId`, the steps of that process template become the project's first tasks; a deactivated template fails with 409.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `teamId` | path | `integer` | yes | Id of the team. |

**Request body** (`CreateProject`)

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | `string` | yes | 1–100 characters |
| `description` | `string \| null` | no | max. 2000 characters |
| `templateId` | `integer \| null` | no | A process template of the same team. Its steps become open tasks of the project. |

**Response** `201 Created` — [`ProjectDetail`](#projectdetail). The created project. Possible errors: 400, 401, 403, 404, 409, 429.

**Example**

```bash
curl -X POST "https://tasca.example.com/api/v1/teams/3/projects" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Office move",
    "description": "Move to the new building in March."
  }'
```

```json
{
  "data": {
    "id": 12,
    "teamId": 3,
    "name": "Office move",
    "description": "Move to the new building in March.",
    "status": "OPEN",
    "createdById": 4,
    "progress": {
      "total": 0,
      "completed": 0
    },
    "statuses": [
      {
        "id": 31,
        "name": "Open",
        "color": "gray",
        "order": 0,
        "done": false
      },
      {
        "id": 32,
        "name": "In progress",
        "color": "blue",
        "order": 1,
        "done": false
      },
      {
        "id": 33,
        "name": "Done",
        "color": "green",
        "order": 2,
        "done": true
      }
    ]
  }
}
```

### Get a project

`GET /projects/{projectId}`

Includes the project's statuses.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `projectId` | path | `integer` | yes | Id of the project. |

**Response** `200 OK` — [`ProjectDetail`](#projectdetail). The project. Possible errors: 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/projects/12" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 12,
    "teamId": 3,
    "name": "Office move",
    "description": "Move to the new building in March.",
    "status": "OPEN",
    "createdById": 4,
    "progress": {
      "total": 8,
      "completed": 3
    },
    "statuses": [
      {
        "id": 31,
        "name": "Open",
        "color": "gray",
        "order": 0,
        "done": false
      },
      {
        "id": 32,
        "name": "In progress",
        "color": "blue",
        "order": 1,
        "done": false
      },
      {
        "id": 33,
        "name": "Done",
        "color": "green",
        "order": 2,
        "done": true
      }
    ]
  }
}
```

### Complete or reopen a project

`PATCH /projects/{projectId}`

A project can only be completed when all of its tasks are completed (409 otherwise). A completed project is read-only until it is reopened.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `projectId` | path | `integer` | yes | Id of the project. |

**Request body** (`UpdateState`)

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `status` | `"OPEN" \| "COMPLETED"` | yes |  |

**Response** `200 OK` — [`ProjectDetail`](#projectdetail). The updated project. Possible errors: 400, 401, 403, 404, 409, 429.

**Example**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/projects/12" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "COMPLETED"
  }'
```

```json
{
  "data": {
    "id": 12,
    "teamId": 3,
    "name": "Office move",
    "description": "Move to the new building in March.",
    "status": "COMPLETED",
    "createdById": 4,
    "progress": {
      "total": 8,
      "completed": 8
    },
    "statuses": [
      {
        "id": 31,
        "name": "Open",
        "color": "gray",
        "order": 0,
        "done": false
      },
      {
        "id": 32,
        "name": "In progress",
        "color": "blue",
        "order": 1,
        "done": false
      },
      {
        "id": 33,
        "name": "Done",
        "color": "green",
        "order": 2,
        "done": true
      }
    ]
  }
}
```

## Project tasks

Tasks of a project. Each task is in one of the project's statuses; a task counts as completed when its status is a done status.

### List the tasks of a project

`GET /projects/{projectId}/tasks`

Ordered by id. The filters can be combined.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `projectId` | path | `integer` | yes | Id of the project. |
| `completed` | query | `boolean` | no | Only completed (`true`) or only open (`false`) tasks. |
| `statusId` | query | `integer` | no | Only tasks in this status. |
| `assigneeId` | query | `integer \| "none"` | no | Only tasks of this user, or `none` for unassigned tasks. |

**Response** `200 OK` — list of [`Task`](#task). The tasks. Possible errors: 400, 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/projects/12/tasks" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 140,
      "projectId": 12,
      "title": "Order moving boxes",
      "description": "60 boxes, delivered to the 2nd floor.",
      "completed": false,
      "status": {
        "id": 31,
        "name": "Open",
        "color": "gray",
        "order": 0,
        "done": false
      },
      "assignee": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "dueDate": "2027-02-15",
      "trackedMinutes": 90,
      "createdAt": "2026-12-13T09:30:00.000Z",
      "updatedAt": "2026-12-13T09:30:00.000Z"
    }
  ]
}
```

### Create a task

`POST /projects/{projectId}/tasks`

Only `title` is required. Without `statusId` the task starts in the project's first open status.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `projectId` | path | `integer` | yes | Id of the project. |

**Request body** (`CreateTask`)

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `title` | `string` | yes | 1–100 characters |
| `description` | `string \| null` | no | Multi-line text; line breaks are kept. — max. 10000 characters |
| `statusId` | `integer` | no | A status of the project. Defaults to the first open status. |
| `assigneeId` | `integer \| null` | no | A member of the project's team. |
| `dueDate` | `string (date) \| null` | no | Calendar day, YYYY-MM-DD. |

**Response** `201 Created` — [`Task`](#task). The created task. Possible errors: 400, 401, 403, 404, 409, 429.

**Example**

```bash
curl -X POST "https://tasca.example.com/api/v1/projects/12/tasks" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Order moving boxes",
    "description": "60 boxes, delivered to the 2nd floor.",
    "assigneeId": 4,
    "dueDate": "2027-02-15"
  }'
```

```json
{
  "data": {
    "id": 140,
    "projectId": 12,
    "title": "Order moving boxes",
    "description": "60 boxes, delivered to the 2nd floor.",
    "completed": false,
    "status": {
      "id": 31,
      "name": "Open",
      "color": "gray",
      "order": 0,
      "done": false
    },
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2027-02-15",
    "trackedMinutes": 90,
    "createdAt": "2026-12-13T09:30:00.000Z",
    "updatedAt": "2026-12-13T09:30:00.000Z"
  }
}
```

### Get a task

`GET /tasks/{taskId}`

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `taskId` | path | `integer` | yes | Id of the task. |

**Response** `200 OK` — [`Task`](#task). The task. Possible errors: 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/tasks/140" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 140,
    "projectId": 12,
    "title": "Order moving boxes",
    "description": "60 boxes, delivered to the 2nd floor.",
    "completed": false,
    "status": {
      "id": 31,
      "name": "Open",
      "color": "gray",
      "order": 0,
      "done": false
    },
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2027-02-15",
    "trackedMinutes": 90,
    "createdAt": "2026-12-13T09:30:00.000Z",
    "updatedAt": "2026-12-13T09:30:00.000Z"
  }
}
```

### Update a task

`PATCH /tasks/{taskId}`

Changes only the given fields. Moving a task to a done status completes it.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `taskId` | path | `integer` | yes | Id of the task. |

**Request body** (`UpdateTask`)

Only the given fields change. `null` clears description, assignee or due date.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `title` | `string` | no | 1–100 characters |
| `description` | `string \| null` | no | max. 10000 characters |
| `statusId` | `integer` | no |  |
| `assigneeId` | `integer \| null` | no |  |
| `dueDate` | `string (date) \| null` | no |  |

**Response** `200 OK` — [`Task`](#task). The updated task. Possible errors: 400, 401, 403, 404, 409, 429.

**Example**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/tasks/140" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "statusId": 32,
    "assigneeId": null
  }'
```

```json
{
  "data": {
    "id": 140,
    "projectId": 12,
    "title": "Order moving boxes",
    "description": "60 boxes, delivered to the 2nd floor.",
    "completed": false,
    "status": {
      "id": 32,
      "name": "In progress",
      "color": "blue",
      "order": 1,
      "done": false
    },
    "assignee": null,
    "dueDate": "2027-02-15",
    "trackedMinutes": 90,
    "createdAt": "2026-12-13T09:30:00.000Z",
    "updatedAt": "2026-12-13T09:30:00.000Z"
  }
}
```

### Complete a task

`POST /tasks/{taskId}/complete`

Moves the task to the project's first done status, like ticking it off in the web interface. No request body.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `taskId` | path | `integer` | yes | Id of the task. |

**Response** `200 OK` — [`Task`](#task). The updated task. Possible errors: 401, 403, 404, 409, 429.

**Example**

```bash
curl -X POST "https://tasca.example.com/api/v1/tasks/140/complete" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 140,
    "projectId": 12,
    "title": "Order moving boxes",
    "description": "60 boxes, delivered to the 2nd floor.",
    "completed": true,
    "status": {
      "id": 33,
      "name": "Done",
      "color": "green",
      "order": 2,
      "done": true
    },
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2027-02-15",
    "trackedMinutes": 90,
    "createdAt": "2026-12-13T09:30:00.000Z",
    "updatedAt": "2026-12-13T09:30:00.000Z"
  }
}
```

### Reopen a task

`POST /tasks/{taskId}/reopen`

Moves the task back to the project's first open status. No request body.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `taskId` | path | `integer` | yes | Id of the task. |

**Response** `200 OK` — [`Task`](#task). The updated task. Possible errors: 401, 403, 404, 409, 429.

**Example**

```bash
curl -X POST "https://tasca.example.com/api/v1/tasks/140/reopen" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 140,
    "projectId": 12,
    "title": "Order moving boxes",
    "description": "60 boxes, delivered to the 2nd floor.",
    "completed": false,
    "status": {
      "id": 31,
      "name": "Open",
      "color": "gray",
      "order": 0,
      "done": false
    },
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2027-02-15",
    "trackedMinutes": 90,
    "createdAt": "2026-12-13T09:30:00.000Z",
    "updatedAt": "2026-12-13T09:30:00.000Z"
  }
}
```

### Delete a task

`DELETE /tasks/{taskId}`

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `taskId` | path | `integer` | yes | Id of the task. |

**Response** `204 No Content` — no content. The task was deleted. Possible errors: 401, 403, 404, 409, 429.

**Example**

```bash
curl -X DELETE "https://tasca.example.com/api/v1/tasks/140" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

## Time entries

Time booked on project tasks. A task can have any number of entries; its `trackedMinutes` is their sum. Every team member can book time for themselves. Only the author or a team administrator can change or delete an entry, and only while the project is open.

### List the time entries of a task

`GET /tasks/{taskId}/time-entries`

Newest day first.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `taskId` | path | `integer` | yes | Id of the task. |

**Response** `200 OK` — list of [`TimeEntry`](#timeentry). The time entries. Possible errors: 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/tasks/140/time-entries" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 610,
      "taskId": 140,
      "user": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "date": "2026-12-14",
      "minutes": 90,
      "note": "Compared offers from three suppliers.",
      "createdAt": "2026-12-14T15:10:00.000Z",
      "updatedAt": "2026-12-14T15:10:00.000Z"
    }
  ]
}
```

### Book time on a task

`POST /tasks/{taskId}/time-entries`

Books time for the key's user. The task's `trackedMinutes` grows by `minutes`.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `taskId` | path | `integer` | yes | Id of the task. |

**Request body** (`CreateTimeEntry`)

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `minutes` | `integer` | yes | Duration in whole minutes, at most one day. — 1–1440 |
| `date` | `string (date)` | yes | Day the work was done, YYYY-MM-DD. |
| `note` | `string \| null` | no | max. 191 characters |

**Response** `201 Created` — [`TimeEntry`](#timeentry). The created time entry. Possible errors: 400, 401, 403, 404, 409, 429.

**Example**

```bash
curl -X POST "https://tasca.example.com/api/v1/tasks/140/time-entries" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "minutes": 90,
    "date": "2026-12-14",
    "note": "Compared offers from three suppliers."
  }'
```

```json
{
  "data": {
    "id": 610,
    "taskId": 140,
    "user": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "date": "2026-12-14",
    "minutes": 90,
    "note": "Compared offers from three suppliers.",
    "createdAt": "2026-12-14T15:10:00.000Z",
    "updatedAt": "2026-12-14T15:10:00.000Z"
  }
}
```

### Update a time entry

`PATCH /time-entries/{timeEntryId}`

Changes only the given fields. Only the author or a team administrator may change an entry (403 otherwise).

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `timeEntryId` | path | `integer` | yes | Id of the time entry. |

**Request body** (`UpdateTimeEntry`)

Only the given fields change. `null` clears the note.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `minutes` | `integer` | no | 1–1440 |
| `date` | `string (date)` | no |  |
| `note` | `string \| null` | no | max. 191 characters |

**Response** `200 OK` — [`TimeEntry`](#timeentry). The updated time entry. Possible errors: 400, 401, 403, 404, 409, 429.

**Example**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/time-entries/610" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "minutes": 120
  }'
```

```json
{
  "data": {
    "id": 610,
    "taskId": 140,
    "user": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "date": "2026-12-14",
    "minutes": 120,
    "note": "Compared offers from three suppliers.",
    "createdAt": "2026-12-14T15:10:00.000Z",
    "updatedAt": "2026-12-14T15:10:00.000Z"
  }
}
```

### Delete a time entry

`DELETE /time-entries/{timeEntryId}`

Only the author or a team administrator may delete an entry (403 otherwise).

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `timeEntryId` | path | `integer` | yes | Id of the time entry. |

**Response** `204 No Content` — no content. The time entry was deleted. Possible errors: 401, 403, 404, 409, 429.

**Example**

```bash
curl -X DELETE "https://tasca.example.com/api/v1/time-entries/610" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

## Project statuses

The columns of a project's board, e.g. "Open", "In review", "Done". A project has at most 20 statuses and always keeps at least one open and one done status.

### List the statuses of a project

`GET /projects/{projectId}/statuses`

Ordered as on the board.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `projectId` | path | `integer` | yes | Id of the project. |

**Response** `200 OK` — list of [`Status`](#status). The statuses. Possible errors: 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/projects/12/statuses" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 31,
      "name": "Open",
      "color": "gray",
      "order": 0,
      "done": false
    },
    {
      "id": 32,
      "name": "In progress",
      "color": "blue",
      "order": 1,
      "done": false
    },
    {
      "id": 33,
      "name": "Done",
      "color": "green",
      "order": 2,
      "done": true
    }
  ]
}
```

### Create a status

`POST /projects/{projectId}/statuses`

The status is added at the end of the board.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `projectId` | path | `integer` | yes | Id of the project. |

**Request body** (`CreateStatus`)

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | `string` | yes | 1–40 characters |
| `color` | `"gray" \| "blue" \| "violet" \| "amber" \| "orange" \| "red" \| "green" \| "teal"` | yes |  |
| `done` | `boolean` | yes |  |

**Response** `201 Created` — [`Status`](#status). The created status. Possible errors: 400, 401, 403, 404, 409, 429.

**Example**

```bash
curl -X POST "https://tasca.example.com/api/v1/projects/12/statuses" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "In review",
    "color": "amber",
    "done": false
  }'
```

```json
{
  "data": {
    "id": 34,
    "name": "In review",
    "color": "amber",
    "order": 3,
    "done": false
  }
}
```

### Update a status

`PATCH /statuses/{statusId}`

Changes only the given fields. Turning the last open or the last done status into the other kind is rejected with 409.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `statusId` | path | `integer` | yes | Id of the status. |

**Request body** (`UpdateStatus`)

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | `string` | no | 1–40 characters |
| `color` | `"gray" \| "blue" \| "violet" \| "amber" \| "orange" \| "red" \| "green" \| "teal"` | no |  |
| `done` | `boolean` | no | Changing it also changes `completed` of the status' tasks. |

**Response** `200 OK` — [`Status`](#status). The updated status. Possible errors: 400, 401, 403, 404, 409, 429.

**Example**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/statuses/34" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Review"
  }'
```

```json
{
  "data": {
    "id": 34,
    "name": "Review",
    "color": "amber",
    "order": 3,
    "done": false
  }
}
```

### Delete a status

`DELETE /statuses/{statusId}`

Its tasks move to the first remaining status of the same kind (open or done). The last open and the last done status cannot be deleted (409).

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `statusId` | path | `integer` | yes | Id of the status. |

**Response** `204 No Content` — no content. The status was deleted. Possible errors: 401, 403, 404, 409, 429.

**Example**

```bash
curl -X DELETE "https://tasca.example.com/api/v1/statuses/34" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

## Processes

Templates and the processes started from them: checklists of tasks and fields that are worked through one by one.

### List the templates of a team

`GET /teams/{teamId}/templates`

Ordered by id, including deactivated templates (`active` is false), which no process can be started from.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `teamId` | path | `integer` | yes | Id of the team. |

**Response** `200 OK` — list of [`Template`](#template). The templates. Possible errors: 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/teams/3/templates" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 9,
      "teamId": 3,
      "name": "Laptop setup",
      "description": "Prepare a laptop for a new colleague.",
      "needsSignature": false,
      "active": true,
      "createdAt": "2026-02-01T10:00:00.000Z",
      "createdBy": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      }
    }
  ]
}
```

### Get a template

`GET /templates/{templateId}`

Includes its tasks and fields with their ids, e.g. to give start values when starting a process. Needs the team role ADMINISTRATOR or OWNER.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `templateId` | path | `integer` | yes | Id of the template. |

**Response** `200 OK` — [`TemplateDetail`](#templatedetail). The template. Possible errors: 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/templates/9" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 9,
    "teamId": 3,
    "name": "Laptop setup",
    "description": "Prepare a laptop for a new colleague.",
    "needsSignature": false,
    "active": true,
    "createdAt": "2026-02-01T10:00:00.000Z",
    "createdBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "tasks": [
      {
        "id": 41,
        "title": "Install operating system",
        "description": "Use the current company image.",
        "order": 0,
        "condition": null,
        "assignee": {
          "id": 4,
          "userName": "j.doe",
          "displayName": "Jane Doe"
        },
        "dueAfterDays": 2
      }
    ],
    "fields": [
      {
        "id": 21,
        "label": "Serial number",
        "placeholder": "e.g. 5CG1234XYZ",
        "type": "TEXT",
        "options": null,
        "required": true,
        "defaultValue": null,
        "order": 0
      }
    ]
  }
}
```

### List the processes of a team

`GET /teams/{teamId}/processes`

By default only open processes, ordered by id. The filters can be combined. Paginated: pass the returned `nextCursor` as `cursor` to get the next page. `nextCursor` is `null` on the last page.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `teamId` | path | `integer` | yes | Id of the team. |
| `includeCompleted` | query | `boolean` | no | Also return completed and cancelled processes. Has no effect together with `status`. — default: false |
| `status` | query | `"OPEN" \| "COMPLETED" \| "CANCELLED"` | no | Only processes with this status. |
| `templateId` | query | `integer` | no | Only processes started from this template. |
| `assigneeId` | query | `integer \| "none"` | no | Only processes of this assignee, or `none` for processes without one. |
| `startedFrom` | query | `string (date)` | no | Only processes started on or after this day (YYYY-MM-DD, in the server's time zone). |
| `startedTo` | query | `string (date)` | no | Only processes started on or before this day (YYYY-MM-DD, in the server's time zone). |
| `query` | query | `string` | no | Only processes in which every word occurs, in the name of the template, a field value or the name of the assignee or of the person who started it. — max. 64 characters |
| `limit` | query | `integer` | no | Page size. — 1–100, default: 50 |
| `cursor` | query | `integer` | no | `nextCursor` of the previous page. |

**Response** `200 OK` — page of [`Process`](#process) with `nextCursor`. A page of processes. Possible errors: 400, 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/teams/3/processes" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 57,
      "teamId": 3,
      "template": {
        "id": 9,
        "name": "Laptop setup"
      },
      "status": "OPEN",
      "createdAt": "2026-12-12T08:00:00.000Z",
      "closedAt": null,
      "cancelReason": null,
      "createdBy": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "assignee": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "dueDate": "2026-12-18",
      "scheduleId": null,
      "progress": {
        "total": 2,
        "completed": 1
      }
    }
  ],
  "nextCursor": null
}
```

### Start a process

`POST /teams/{teamId}/processes`

Creates a process from a template of the team, with all of its tasks open. A field starts with its value in `values`, else with the template's default value, else empty. Fails with 409 if the template is deactivated.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `teamId` | path | `integer` | yes | Id of the team. |

**Request body** (`CreateProcess`)

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `templateId` | `integer` | yes | A template of the same team. |
| `assigneeId` | `integer \| null` | no | A member of the team. |
| `dueDate` | `string (date) \| null` | no | Calendar day, YYYY-MM-DD. |
| `values` | `object[]` | no | Start values by template field (ids as in `GET /templates/{templateId}`). Other fields start with the template's default value. |

**Response** `201 Created` — [`ProcessDetail`](#processdetail). The created process. Possible errors: 400, 401, 403, 404, 409, 429.

**Example**

```bash
curl -X POST "https://tasca.example.com/api/v1/teams/3/processes" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "templateId": 9,
    "assigneeId": 4,
    "dueDate": "2026-12-18",
    "values": [
      {
        "fieldId": 21,
        "value": "5CG1234XYZ"
      }
    ]
  }'
```

```json
{
  "data": {
    "id": 57,
    "teamId": 3,
    "template": {
      "id": 9,
      "name": "Laptop setup",
      "description": "Prepare a laptop for a new colleague."
    },
    "status": "OPEN",
    "createdAt": "2026-12-12T08:00:00.000Z",
    "closedAt": null,
    "cancelReason": null,
    "createdBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2026-12-18",
    "scheduleId": null,
    "progress": {
      "total": 2,
      "completed": 0
    },
    "closedBy": null,
    "templateChanged": false,
    "tasks": [
      {
        "id": 801,
        "title": "Install operating system",
        "description": "Use the current company image.",
        "order": 0,
        "completed": false,
        "status": "OPEN",
        "applicable": true,
        "assignee": {
          "id": 4,
          "userName": "j.doe",
          "displayName": "Jane Doe"
        },
        "dueDate": "2026-12-14",
        "note": null,
        "completedAt": null,
        "completedBy": null,
        "updatedAt": "2026-12-12T08:20:00.000Z"
      },
      {
        "id": 802,
        "title": "Join the domain",
        "description": "",
        "order": 1,
        "completed": false,
        "status": "OPEN",
        "applicable": true,
        "assignee": null,
        "dueDate": null,
        "note": null,
        "completedAt": null,
        "completedBy": null,
        "updatedAt": "2026-12-12T08:00:00.000Z"
      }
    ],
    "fields": [
      {
        "id": 402,
        "label": "Serial number",
        "placeholder": "e.g. 5CG1234XYZ",
        "type": "TEXT",
        "options": null,
        "required": true,
        "order": 0,
        "value": "5CG1234XYZ",
        "updatedAt": "2026-12-12T08:05:00.000Z"
      }
    ],
    "signature": {
      "required": false,
      "signed": false,
      "signerName": null,
      "signedAt": null,
      "signedBy": null,
      "changedAfterSigning": null
    }
  }
}
```

### Get a process

`GET /processes/{processId}`

Includes its tasks and fields in template order.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `processId` | path | `integer` | yes | Id of the process. |

**Response** `200 OK` — [`ProcessDetail`](#processdetail). The process. Possible errors: 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/processes/57" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 57,
    "teamId": 3,
    "template": {
      "id": 9,
      "name": "Laptop setup",
      "description": "Prepare a laptop for a new colleague."
    },
    "status": "OPEN",
    "createdAt": "2026-12-12T08:00:00.000Z",
    "closedAt": null,
    "cancelReason": null,
    "createdBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2026-12-18",
    "scheduleId": null,
    "progress": {
      "total": 2,
      "completed": 1
    },
    "closedBy": null,
    "templateChanged": false,
    "tasks": [
      {
        "id": 801,
        "title": "Install operating system",
        "description": "Use the current company image.",
        "order": 0,
        "completed": true,
        "status": "COMPLETED",
        "applicable": true,
        "assignee": {
          "id": 4,
          "userName": "j.doe",
          "displayName": "Jane Doe"
        },
        "dueDate": "2026-12-14",
        "note": "Image 2026-11",
        "completedAt": "2026-12-12T08:20:00.000Z",
        "completedBy": {
          "id": 4,
          "userName": "j.doe",
          "displayName": "Jane Doe"
        },
        "updatedAt": "2026-12-12T08:20:00.000Z"
      },
      {
        "id": 802,
        "title": "Join the domain",
        "description": "",
        "order": 1,
        "completed": false,
        "status": "OPEN",
        "applicable": true,
        "assignee": null,
        "dueDate": null,
        "note": null,
        "completedAt": null,
        "completedBy": null,
        "updatedAt": "2026-12-12T08:00:00.000Z"
      }
    ],
    "fields": [
      {
        "id": 402,
        "label": "Serial number",
        "placeholder": "e.g. 5CG1234XYZ",
        "type": "TEXT",
        "options": null,
        "required": true,
        "order": 0,
        "value": "5CG1234XYZ",
        "updatedAt": "2026-12-12T08:05:00.000Z"
      }
    ],
    "signature": {
      "required": false,
      "signed": false,
      "signerName": null,
      "signedAt": null,
      "signedBy": null,
      "changedAfterSigning": null
    }
  }
}
```

### Update, complete, cancel or reopen a process

`PATCH /processes/{processId}`

A process can only be completed when every task that applies is completed or not applicable, all required fields are filled and a required signature has been given (409 otherwise). An open process can also be cancelled, with a `cancelReason`. A completed or cancelled process is read-only until it is reopened.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `processId` | path | `integer` | yes | Id of the process. |

**Request body** (`UpdateProcess`)

Only the given fields change. Assignee and due date can only be changed while the process is open (or together with `status: OPEN`). If one of the changes fails, none of them is saved.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `status` | `"OPEN" \| "COMPLETED" \| "CANCELLED"` | no |  |
| `cancelReason` | `string` | no | Why the process is cancelled. Required with `status: CANCELLED`, not allowed otherwise. — 1–1000 characters |
| `assigneeId` | `integer \| null` | no | A member of the team; `null` removes the assignee. |
| `dueDate` | `string (date) \| null` | no | Calendar day, YYYY-MM-DD; `null` removes it. |

**Response** `200 OK` — [`ProcessDetail`](#processdetail). The updated process. Possible errors: 400, 401, 403, 404, 409, 429.

**Example**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/processes/57" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "COMPLETED"
  }'
```

```json
{
  "data": {
    "id": 57,
    "teamId": 3,
    "template": {
      "id": 9,
      "name": "Laptop setup",
      "description": "Prepare a laptop for a new colleague."
    },
    "status": "COMPLETED",
    "createdAt": "2026-12-12T08:00:00.000Z",
    "closedAt": "2026-12-12T09:00:00.000Z",
    "cancelReason": null,
    "createdBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2026-12-18",
    "scheduleId": null,
    "progress": {
      "total": 2,
      "completed": 2
    },
    "closedBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "templateChanged": false,
    "tasks": [
      {
        "id": 801,
        "title": "Install operating system",
        "description": "Use the current company image.",
        "order": 0,
        "completed": true,
        "status": "COMPLETED",
        "applicable": true,
        "assignee": {
          "id": 4,
          "userName": "j.doe",
          "displayName": "Jane Doe"
        },
        "dueDate": "2026-12-14",
        "note": "Image 2026-11",
        "completedAt": "2026-12-12T08:20:00.000Z",
        "completedBy": {
          "id": 4,
          "userName": "j.doe",
          "displayName": "Jane Doe"
        },
        "updatedAt": "2026-12-12T08:20:00.000Z"
      },
      {
        "id": 802,
        "title": "Join the domain",
        "description": "",
        "order": 1,
        "completed": true,
        "status": "COMPLETED",
        "applicable": true,
        "assignee": null,
        "dueDate": null,
        "note": null,
        "completedAt": null,
        "completedBy": null,
        "updatedAt": "2026-12-12T08:00:00.000Z"
      }
    ],
    "fields": [
      {
        "id": 402,
        "label": "Serial number",
        "placeholder": "e.g. 5CG1234XYZ",
        "type": "TEXT",
        "options": null,
        "required": true,
        "order": 0,
        "value": "5CG1234XYZ",
        "updatedAt": "2026-12-12T08:05:00.000Z"
      }
    ],
    "signature": {
      "required": false,
      "signed": false,
      "signerName": null,
      "signedAt": null,
      "signedBy": null,
      "changedAfterSigning": null
    }
  }
}
```

### List what happened to a process

`GET /processes/{processId}/history`

Newest first and paginated like the list of processes: who started, completed, cancelled or signed the process and who changed which value, task, assignee or due date. Edits of the same value by the same user within a few minutes are one entry.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `processId` | path | `integer` | yes | Id of the process. |
| `limit` | query | `integer` | no | Page size. — 1–100, default: 50 |
| `cursor` | query | `integer` | no | `nextCursor` of the previous page. |

**Response** `200 OK` — page of [`ProcessEvent`](#processevent) with `nextCursor`. A page of entries. Possible errors: 400, 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/processes/57/history" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 1204,
      "type": "STEP_COMPLETED",
      "createdAt": "2026-12-12T08:20:00.000Z",
      "user": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "targetId": 801,
      "targetName": "Install operating system",
      "oldValue": null,
      "newValue": null
    },
    {
      "id": 1203,
      "type": "FIELD_CHANGED",
      "createdAt": "2026-12-12T08:05:00.000Z",
      "user": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "targetId": 402,
      "targetName": "Serial number",
      "oldValue": null,
      "newValue": "5CG1234XYZ"
    }
  ],
  "nextCursor": null
}
```

### Update a process task

`PATCH /processes/{processId}/tasks/{taskId}`

Completes or reopens a task, marks it as not applicable, or changes its note, assignee or due date.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `processId` | path | `integer` | yes | Id of the process. |
| `taskId` | path | `integer` | yes | Id of the process task. |

**Request body** (`UpdateProcessTask`)

Only the given fields change. Give `completed` or `status`, not both.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `completed` | `boolean` | no | `true` completes the task, `false` reopens it. |
| `status` | `"OPEN" \| "COMPLETED" \| "SKIPPED"` | no | SKIPPED marks the task as not applicable. |
| `note` | `string \| null` | no | `null` or an empty text removes the note. — max. 2000 characters |
| `assigneeId` | `integer \| null` | no | A member of the team; `null` removes the assignee. |
| `dueDate` | `string (date) \| null` | no | Calendar day, YYYY-MM-DD; `null` removes it. |

**Response** `200 OK` — [`ProcessTask`](#processtask). The updated task. Possible errors: 400, 401, 403, 404, 409, 429.

**Example**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/processes/57/tasks/801" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "completed": true
  }'
```

```json
{
  "data": {
    "id": 801,
    "title": "Install operating system",
    "description": "Use the current company image.",
    "order": 0,
    "completed": true,
    "status": "COMPLETED",
    "applicable": true,
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2026-12-14",
    "note": "Image 2026-11",
    "completedAt": "2026-12-12T08:20:00.000Z",
    "completedBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "updatedAt": "2026-12-12T08:20:00.000Z"
  }
}
```

### Fill in a process field

`PATCH /processes/{processId}/fields/{fieldId}`

The value is stored as text: numbers as digits, DATE fields as YYYY-MM-DD and SELECT fields as one of their `options`. An empty text clears the field.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `processId` | path | `integer` | yes | Id of the process. |
| `fieldId` | path | `integer` | yes | Id of the process field. |

**Request body** (`UpdateProcessField`)

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `string` | yes | max. 10000 characters |

**Response** `200 OK` — [`ProcessField`](#processfield). The updated field. Possible errors: 400, 401, 403, 404, 409, 429.

**Example**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/processes/57/fields/402" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "value": "5CG1234XYZ"
  }'
```

```json
{
  "data": {
    "id": 402,
    "label": "Serial number",
    "placeholder": "e.g. 5CG1234XYZ",
    "type": "TEXT",
    "options": null,
    "required": true,
    "order": 0,
    "value": "5CG1234XYZ",
    "updatedAt": "2026-12-12T08:05:00.000Z"
  }
}
```

## Recurring processes

Schedules that start a process from a template automatically, e.g. on the 1st of every month. Only team administrators can see and change them. Days are calendar days in the server's time zone; a due process starts shortly after midnight. If the server was down, missed days are caught up with a single process. A template has at most 20 schedules.

### List the schedules of a template

`GET /templates/{templateId}/schedules`

Oldest first. Needs the team role ADMINISTRATOR or OWNER.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `templateId` | path | `integer` | yes | Id of the template. |

**Response** `200 OK` — list of [`Schedule`](#schedule). The schedules. Possible errors: 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/templates/9/schedules" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 15,
      "templateId": 9,
      "frequency": "MONTHLY",
      "interval": 1,
      "weekday": null,
      "dayOfMonth": 1,
      "month": null,
      "startDate": "2026-12-13",
      "active": true,
      "nextRunOn": "2027-01-01",
      "lastRunAt": null,
      "lastProcess": null,
      "assignee": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "dueAfterDays": 7,
      "values": [
        {
          "fieldId": 21,
          "label": "Serial number",
          "value": "5CG1234XYZ"
        }
      ],
      "createdBy": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "createdAt": "2026-12-13T10:00:00.000Z",
      "updatedAt": "2026-12-13T10:00:00.000Z"
    }
  ]
}
```

### Create a schedule

`POST /templates/{templateId}/schedules`

If today is one of the schedule's days, the first process starts today. Deactivated templates get no new schedules (409), and their existing schedules wait until the template is activated again.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `templateId` | path | `integer` | yes | Id of the template. |

**Request body** (`CreateSchedule`)

`weekday` is required for WEEKLY, `dayOfMonth` for MONTHLY, `month` and `dayOfMonth` for YEARLY. Fields the frequency does not use are ignored.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `frequency` | `"DAILY" \| "WEEKLY" \| "MONTHLY" \| "YEARLY"` | yes |  |
| `interval` | `integer` | no | Every how many days, weeks, months or years, e.g. 3 with MONTHLY = every quarter. — 1–365, default: 1 |
| `weekday` | `integer \| null` | no | WEEKLY only: 1 (Monday) to 7 (Sunday). — 1–7 |
| `dayOfMonth` | `integer \| null` | no | MONTHLY and YEARLY only. In shorter months, the last day of the month. — 1–31 |
| `month` | `integer \| null` | no | YEARLY only: 1 (January) to 12. — 1–12 |
| `startDate` | `string (date)` | no | First day the schedule may run, YYYY-MM-DD. Defaults to today. |
| `active` | `boolean` | no | `false` creates the schedule paused. — default: true |
| `assigneeId` | `integer \| null` | no | A member of the template's team; assignee of the processes the schedule starts. |
| `dueAfterDays` | `integer \| null` | no | Due date of the processes the schedule starts, in days after their start. — 0–365 |
| `values` | `object[]` | no | What the started processes have filled in, by template field (ids as in `GET /templates/{templateId}`), e.g. always the same server. Other fields start with the template's default value. Replaces all values; an empty list removes them. |

**Response** `201 Created` — [`Schedule`](#schedule). The created schedule. Possible errors: 400, 401, 403, 404, 409, 429.

**Example**

```bash
curl -X POST "https://tasca.example.com/api/v1/templates/9/schedules" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "frequency": "MONTHLY",
    "dayOfMonth": 1,
    "assigneeId": 4,
    "dueAfterDays": 7,
    "values": [
      {
        "fieldId": 21,
        "value": "5CG1234XYZ"
      }
    ]
  }'
```

```json
{
  "data": {
    "id": 15,
    "templateId": 9,
    "frequency": "MONTHLY",
    "interval": 1,
    "weekday": null,
    "dayOfMonth": 1,
    "month": null,
    "startDate": "2026-12-13",
    "active": true,
    "nextRunOn": "2027-01-01",
    "lastRunAt": null,
    "lastProcess": null,
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueAfterDays": 7,
    "values": [
      {
        "fieldId": 21,
        "label": "Serial number",
        "value": "5CG1234XYZ"
      }
    ],
    "createdBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "createdAt": "2026-12-13T10:00:00.000Z",
    "updatedAt": "2026-12-13T10:00:00.000Z"
  }
}
```

### Get a schedule

`GET /schedules/{scheduleId}`

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `scheduleId` | path | `integer` | yes | Id of the schedule. |

**Response** `200 OK` — [`Schedule`](#schedule). The schedule. Possible errors: 401, 403, 404, 429.

**Example**

```bash
curl "https://tasca.example.com/api/v1/schedules/15" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 15,
    "templateId": 9,
    "frequency": "MONTHLY",
    "interval": 1,
    "weekday": null,
    "dayOfMonth": 1,
    "month": null,
    "startDate": "2026-12-13",
    "active": true,
    "nextRunOn": "2027-01-01",
    "lastRunAt": null,
    "lastProcess": null,
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueAfterDays": 7,
    "values": [
      {
        "fieldId": 21,
        "label": "Serial number",
        "value": "5CG1234XYZ"
      }
    ],
    "createdBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "createdAt": "2026-12-13T10:00:00.000Z",
    "updatedAt": "2026-12-13T10:00:00.000Z"
  }
}
```

### Update, pause or resume a schedule

`PATCH /schedules/{scheduleId}`

Changes only the given fields.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `scheduleId` | path | `integer` | yes | Id of the schedule. |

**Request body** (`UpdateSchedule`)

Only the given fields change; the resulting rule has to be complete (e.g. switching to WEEKLY needs a `weekday`). A changed rule moves `nextRunOn` to its next day from today on. Resuming (`active: true`) does not catch up on the days the schedule was paused.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `frequency` | `"DAILY" \| "WEEKLY" \| "MONTHLY" \| "YEARLY"` | no |  |
| `interval` | `integer` | no | Every how many days, weeks, months or years, e.g. 3 with MONTHLY = every quarter. — 1–365 |
| `weekday` | `integer \| null` | no | WEEKLY only: 1 (Monday) to 7 (Sunday). — 1–7 |
| `dayOfMonth` | `integer \| null` | no | MONTHLY and YEARLY only. In shorter months, the last day of the month. — 1–31 |
| `month` | `integer \| null` | no | YEARLY only: 1 (January) to 12. — 1–12 |
| `startDate` | `string (date)` | no |  |
| `active` | `boolean` | no |  |
| `assigneeId` | `integer \| null` | no | A member of the template's team; assignee of the processes the schedule starts. |
| `dueAfterDays` | `integer \| null` | no | Due date of the processes the schedule starts, in days after their start. — 0–365 |
| `values` | `object[]` | no | What the started processes have filled in, by template field (ids as in `GET /templates/{templateId}`), e.g. always the same server. Other fields start with the template's default value. Replaces all values; an empty list removes them. |

**Response** `200 OK` — [`Schedule`](#schedule). The updated schedule. Possible errors: 400, 401, 403, 404, 429.

**Example**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/schedules/15" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "active": false
  }'
```

```json
{
  "data": {
    "id": 15,
    "templateId": 9,
    "frequency": "MONTHLY",
    "interval": 1,
    "weekday": null,
    "dayOfMonth": 1,
    "month": null,
    "startDate": "2026-12-13",
    "active": false,
    "nextRunOn": "2027-01-01",
    "lastRunAt": null,
    "lastProcess": null,
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueAfterDays": 7,
    "values": [
      {
        "fieldId": 21,
        "label": "Serial number",
        "value": "5CG1234XYZ"
      }
    ],
    "createdBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "createdAt": "2026-12-13T10:00:00.000Z",
    "updatedAt": "2026-12-13T10:00:00.000Z"
  }
}
```

### Delete a schedule

`DELETE /schedules/{scheduleId}`

Processes the schedule started are kept; their `scheduleId` becomes `null`.

**Parameters**

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `scheduleId` | path | `integer` | yes | Id of the schedule. |

**Response** `204 No Content` — no content. The schedule was deleted. Possible errors: 401, 403, 404, 429.

**Example**

```bash
curl -X DELETE "https://tasca.example.com/api/v1/schedules/15" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

## Objects

The objects returned by the endpoints.

### User

Public profile of a user.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `userName` | `string` | yes |  |
| `displayName` | `string \| null` | yes |  |

### Me

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `userName` | `string` | yes |  |
| `displayName` | `string \| null` | yes |  |
| `role` | `"ADMINISTRATOR" \| "OPERATOR" \| "USER"` | yes | Global role. |

### Team

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `name` | `string` | yes |  |
| `description` | `string \| null` | yes |  |
| `personal` | `boolean` | yes | Personal area of a single user. |
| `createdAt` | `string (date-time)` | yes |  |
| `memberCount` | `integer` | yes |  |
| `role` | `"OWNER" \| "ADMINISTRATOR" \| "MEMBER"` | yes | Your role in the team. |

### TeamMember

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `user` | `User` | yes |  |
| `role` | `"OWNER" \| "ADMINISTRATOR" \| "MEMBER"` | yes |  |
| `joinedAt` | `string (date-time)` | yes |  |

### Progress

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `total` | `integer` | yes |  |
| `completed` | `integer` | yes |  |

### Project

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `teamId` | `integer` | yes |  |
| `name` | `string` | yes |  |
| `description` | `string \| null` | yes |  |
| `status` | `"OPEN" \| "COMPLETED"` | yes |  |
| `createdById` | `integer \| null` | yes |  |
| `progress` | `Progress` | yes |  |

### ProjectDetail

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `teamId` | `integer` | yes |  |
| `name` | `string` | yes |  |
| `description` | `string \| null` | yes |  |
| `status` | `"OPEN" \| "COMPLETED"` | yes |  |
| `createdById` | `integer \| null` | yes |  |
| `progress` | `Progress` | yes |  |
| `statuses` | `Status[]` | yes | Ordered as on the board. |

### Status

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `name` | `string` | yes |  |
| `color` | `"gray" \| "blue" \| "violet" \| "amber" \| "orange" \| "red" \| "green" \| "teal"` | yes |  |
| `order` | `integer` | yes |  |
| `done` | `boolean` | yes | Tasks in this status count as completed. |

### Task

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `projectId` | `integer` | yes |  |
| `title` | `string` | yes |  |
| `description` | `string \| null` | yes |  |
| `completed` | `boolean` | yes | Whether the task's status is a done status. |
| `status` | `Status \| null` | yes |  |
| `assignee` | `User \| null` | yes |  |
| `dueDate` | `string (date) \| null` | yes |  |
| `trackedMinutes` | `integer` | yes | Sum of the task's time entries, in minutes. |
| `createdAt` | `string (date-time)` | yes |  |
| `updatedAt` | `string (date-time)` | yes |  |

### TimeEntry

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `taskId` | `integer` | yes |  |
| `user` | `User \| null` | yes | Who spent the time. |
| `date` | `string (date)` | yes | Day the work was done. |
| `minutes` | `integer` | yes | 1–1440 |
| `note` | `string \| null` | yes |  |
| `createdAt` | `string (date-time)` | yes |  |
| `updatedAt` | `string (date-time)` | yes |  |

### Template

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `teamId` | `integer` | yes |  |
| `name` | `string` | yes |  |
| `description` | `string \| null` | yes |  |
| `needsSignature` | `boolean` | yes |  |
| `active` | `boolean` | yes | Deactivated templates (false) start no new processes, schedules or projects; their existing processes stay. |
| `createdAt` | `string (date-time)` | yes |  |
| `createdBy` | `User \| null` | yes |  |

### TemplateDetail

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `teamId` | `integer` | yes |  |
| `name` | `string` | yes |  |
| `description` | `string \| null` | yes |  |
| `needsSignature` | `boolean` | yes |  |
| `active` | `boolean` | yes | Deactivated templates (false) start no new processes, schedules or projects; their existing processes stay. |
| `createdAt` | `string (date-time)` | yes |  |
| `createdBy` | `User \| null` | yes |  |
| `tasks` | `TemplateTask[]` | yes |  |
| `fields` | `TemplateField[]` | yes |  |

### TemplateTask

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `title` | `string` | yes |  |
| `description` | `string` | yes | Instructions, with line breaks. May contain links and commands in backticks, which the web interface formats. |
| `order` | `integer` | yes |  |
| `condition` | `object \| null` | yes | The task only applies while the SELECT field `fieldId` has one of `values`; `null` if it always applies. |
| `assignee` | `User \| null` | yes | Who takes care of the task in new processes. |
| `dueAfterDays` | `integer \| null` | yes | Due date of the task in new processes, in days after their start. — 0–365 |

### TemplateField

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `label` | `string` | yes |  |
| `placeholder` | `string \| null` | yes |  |
| `type` | `"TEXT" \| "NUMBER" \| "DATE" \| "SELECT"` | yes |  |
| `options` | `string[] \| null` | yes | SELECT only: the choices. |
| `required` | `boolean` | yes | Whether the field has to be filled before a process can be completed. |
| `defaultValue` | `string \| null` | yes | Value the field starts with in new processes. |
| `order` | `integer` | yes |  |

### Process

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `teamId` | `integer` | yes |  |
| `template` | `object` | yes |  |
| `status` | `"OPEN" \| "COMPLETED" \| "CANCELLED"` | yes |  |
| `createdAt` | `string (date-time)` | yes |  |
| `closedAt` | `string (date-time) \| null` | yes | When the process was completed or cancelled. |
| `cancelReason` | `string \| null` | yes | Why the process was cancelled; `null` otherwise. |
| `createdBy` | `User \| null` | yes |  |
| `assignee` | `User \| null` | yes | Team member responsible for the process. |
| `dueDate` | `string (date) \| null` | yes | Day the process should be completed by. |
| `scheduleId` | `integer \| null` | yes | The schedule that started the process; `null` if it was started by hand. |
| `progress` | `Progress` | yes | Counts only tasks that apply; tasks marked as not applicable count as completed. |

### ProcessDetail

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `teamId` | `integer` | yes |  |
| `template` | `object` | no |  |
| `status` | `"OPEN" \| "COMPLETED" \| "CANCELLED"` | yes |  |
| `createdAt` | `string (date-time)` | yes |  |
| `closedAt` | `string (date-time) \| null` | yes | When the process was completed or cancelled. |
| `cancelReason` | `string \| null` | yes | Why the process was cancelled; `null` otherwise. |
| `createdBy` | `User \| null` | yes |  |
| `assignee` | `User \| null` | yes | Team member responsible for the process. |
| `dueDate` | `string (date) \| null` | yes | Day the process should be completed by. |
| `scheduleId` | `integer \| null` | yes | The schedule that started the process; `null` if it was started by hand. |
| `progress` | `Progress` | yes | Counts only tasks that apply; tasks marked as not applicable count as completed. |
| `closedBy` | `User \| null` | yes | Who completed or cancelled the process. |
| `templateChanged` | `boolean` | yes | The template has changed since the process was started. A process keeps the fields and tasks it was started with; it can be updated to the current template in the web interface. |
| `tasks` | `ProcessTask[]` | yes |  |
| `fields` | `ProcessField[]` | yes |  |
| `signature` | `object` | yes | Signatures can only be given in the web interface; the image is not exposed. |

### ProcessTask

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `title` | `string` | yes |  |
| `description` | `string` | yes | Instructions, with line breaks. May contain links and commands in backticks, which the web interface formats. |
| `order` | `integer` | yes |  |
| `completed` | `boolean` | yes |  |
| `status` | `"OPEN" \| "COMPLETED" \| "SKIPPED"` | yes | SKIPPED = marked as not applicable. |
| `applicable` | `boolean` | yes | `false` for a conditional task whose condition (a value of a choice field) is not met. Such tasks do not block completing the process. |
| `assignee` | `User \| null` | yes | Team member who takes care of the task; `null` leaves it to the assignee of the process. |
| `dueDate` | `string (date) \| null` | yes | Day the task should be done by. |
| `note` | `string \| null` | yes |  |
| `completedAt` | `string (date-time) \| null` | yes | When the task was completed or marked as not applicable. |
| `completedBy` | `User \| null` | yes |  |
| `updatedAt` | `string (date-time)` | yes |  |

### ProcessField

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `label` | `string` | yes |  |
| `placeholder` | `string \| null` | yes |  |
| `type` | `"TEXT" \| "NUMBER" \| "DATE" \| "SELECT"` | yes |  |
| `options` | `string[] \| null` | yes | SELECT only: the choices. |
| `required` | `boolean` | yes | Whether the field has to be filled before the process can be completed. |
| `order` | `integer` | yes |  |
| `value` | `string` | yes | Empty until filled in. |
| `updatedAt` | `string (date-time)` | yes |  |

### ProcessEvent

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `type` | `"STARTED" \| "SCHEDULED" \| "FIELD_CHANGED" \| "FIELD_REMOVED" \| "STEP_COMPLETED" \| "STEP_SKIPPED" \| "STEP_REOPENED" \| "STEP_NOTE_CHANGED" \| "STEP_ASSIGNEE_CHANGED" \| "STEP_DUE_DATE_CHANGED" \| "ASSIGNEE_CHANGED" \| "DUE_DATE_CHANGED" \| "SIGNED" \| "COMPLETED" \| "CANCELLED" \| "REOPENED" \| "TEMPLATE_UPDATED"` | yes |  |
| `createdAt` | `string (date-time)` | yes |  |
| `user` | `User \| null` | yes | Who did it; `null` for a schedule or if it is not known. |
| `targetId` | `integer \| null` | yes | Id of the task or field the entry is about. |
| `targetName` | `string \| null` | yes | Title of the task or label of the field at that time. |
| `oldValue` | `string \| null` | yes | What a value, note, assignee (by name) or due date was before; `null` if it was empty. |
| `newValue` | `string \| null` | yes | What it was changed to. For SIGNED the name of the signer, for CANCELLED the reason. |

### Schedule

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `integer` | yes |  |
| `templateId` | `integer` | yes |  |
| `frequency` | `"DAILY" \| "WEEKLY" \| "MONTHLY" \| "YEARLY"` | yes |  |
| `interval` | `integer` | yes | Every how many days, weeks, months or years, e.g. 3 with MONTHLY = every quarter. — 1–365 |
| `weekday` | `integer \| null` | yes | WEEKLY only: 1 (Monday) to 7 (Sunday). — 1–7 |
| `dayOfMonth` | `integer \| null` | yes | MONTHLY and YEARLY only. In shorter months, the last day of the month. — 1–31 |
| `month` | `integer \| null` | yes | YEARLY only: 1 (January) to 12. — 1–12 |
| `startDate` | `string (date)` | yes | First day the schedule may run; intervals count from here. |
| `active` | `boolean` | yes | Paused schedules start no processes. |
| `nextRunOn` | `string (date)` | yes | Day the next process starts, if the schedule is active. |
| `lastRunAt` | `string (date-time) \| null` | yes | When the schedule last started a process. |
| `lastProcess` | `object \| null` | yes | The process the schedule started last. |
| `assignee` | `User \| null` | yes | Assignee of the processes the schedule starts. |
| `dueAfterDays` | `integer \| null` | yes | Due date of the processes the schedule starts, in days after their start. — 0–365 |
| `values` | `object[]` | yes | What the started processes have filled in; other fields start with the template's default value. |
| `createdBy` | `User \| null` | yes |  |
| `createdAt` | `string (date-time)` | yes |  |
| `updatedAt` | `string (date-time)` | yes |  |
