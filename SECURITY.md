# Security policy

tasca stores user accounts, API keys and, depending on the setup, credentials for directory and mail servers. Security reports are therefore handled with priority.

## Supported versions

Security fixes are released for the latest version only. Update to the current `latest` image before reporting an issue, if possible.

| Version                                        | Supported                   |
| ---------------------------------------------- | --------------------------- |
| `latest` image / `main` branch                 | Yes                         |
| Older images (`sha-<short>`) and older commits | No                          |
| Other branches                                 | No, but reports are welcome |

## Reporting a vulnerability

**Do not report vulnerabilities in public issues or pull requests.**

Use [GitHub's private vulnerability reporting](https://github.com/jqnn/tasca/security/advisories/new) instead, or email [contact@alytic.de](mailto:contact@alytic.de) if you have no GitHub account. Please include:

- the affected version or image tag
- how tasca is deployed (Docker or from source, reverse proxy, local accounts or AD/LDAP)
- the steps to reproduce the issue, or a proof of concept
- the impact you expect, and which account role an attacker needs

Remove passwords, API keys, and other credentials from logs and configuration files before sending them.

## What to expect

| Step                             | Target                                         |
| -------------------------------- | ---------------------------------------------- |
| First response                   | Within 7 days                                  |
| Fix for critical vulnerabilities | Within 30 days of confirmation, where possible |

You will be kept informed about the progress. Once a fix is available, a security advisory is published, and you are credited in it unless you prefer to remain anonymous. Please keep the details confidential until then.

## Scope

In scope is the code in this repository and the Docker images published from it. Examples:

- bypassing sign-in or the initial setup
- accounts doing or reading more than their global or team role allows, including access to other teams
- API keys that work after being revoked, or with more permissions than their user has
- disclosure of password hashes, API keys, or directory and mail server credentials

Not in scope:

- vulnerabilities in MariaDB, MySQL, or the connected directory and mail servers, which should be reported to those projects
- attacks that require an administrator account, access to the host, or access to the database
- bypassing rate limits on installations without a reverse proxy that overwrites the client IP headers, as described in the [README](README.md#reverse-proxy-and-rate-limiting)
- installations that are exposed to the internet without HTTPS
