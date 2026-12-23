# Acceptable Solutions: Secrets

This is the acceptable solutions list for
[`standards/032-secrets.md`](../standards/032-secrets.md).

A solution must have the four properties that SE10 states before it is added to
this list.

## The Store

A *secret store* is the running service that holds the values of the secrets.
The *hosting platform* is the system that runs the service's processes,
together with the components that deliver configuration to them. The hosting
platform determines which store it is, and a repository does not (SE10).

| Class | Implementations checked | Notes against 032 |
|---|---|---|
| The secret manager of the hosting provider | AWS Secrets Manager and SSM Parameter Store; Google Secret Manager; Azure Key Vault | SE10 states that the hosting platform determines the store. This class is the default result of that rule. Versions of a value and a log of each access are built in. The limits on access for each environment and each service are a question of access policy. The hosting platform's own identity system answers that question. |
| A hosted manager | Doppler, Infisical | It has the three properties that SE10 requires of a store. It is usually a source that is synchronized into the hosting platform's native store. It is not usually a second store beside that one. For this reason, the delivery table below does not change. |
| A self-hosted manager | HashiCorp Vault, OpenBao | It has the properties. The team that runs it does all of the operational work. This includes unsealing the store, which means unlocking it after a start, and making its backup under [`028-backup-and-recovery.md`](../standards/028-backup-and-recovery.md). |

## Delivery, for Each of SE10's Runtime Classes

Delivery is the step that takes a secret from the store to the process that
needs it. A *secrets operator* is a program that runs in an orchestrator and
copies the entries of the store into the orchestrator's own secret objects.

| SE10 runtime class | Implementations checked | What to verify before adopting |
|---|---|---|
| An orchestrator with a native secret object | **External Secrets Operator**, which is a secrets operator, copies the entries of the store into native `Secret` objects and keeps them synchronized. **Secrets Store CSI Driver** mounts the entries of the store as files. It can also copy them to a `Secret`, for use as variables. | Verify that a provider plugin exists for your store. Verify also that rotation is a refresh interval or a rotation poll that you can state. SE7's `reissue` mode requires the file to be rotated in place. |
| Managed container services | The hosting platform's own injection: ECS task-definition `secrets`, Cloud Run secret environment variables and volume mounts, Azure Container Apps secret references | Verify that the hosting platform injects the secret **by reference at start**. The pipeline must not write the value into the task definition. That would put a value in a deployment artifact, which does not comply with SE4. |
| Virtual machines and init-system units | An agent writes the secrets from the store into the unit's `EnvironmentFile=`, or into `$CREDENTIALS_DIRECTORY` through `LoadCredential=`. Vault Agent and `consul-template` are the established agents for this purpose. | Verify that the agent runs as its own unit, under the identity that the hosting platform gives to the machine. Verify also that the unit of the service holds no credential for the store. |
| The developer's machine | `.env`, which is created from `.env.example`, as SE9 states | Nothing requires verification, because this class deliberately uses no product. A hosted manager can supply a development configuration for each developer, and that configuration can fill the file. The process is still not a client of that manager. |
| The pipeline | The CI system's own secret store. OIDC federation to the cloud replaces a long-lived key. | Verify that the job that deploys gives the hosting platform a **reference**, never a value. |

## Refused Solutions, and the Rule That Refuses Each

| Solution | Refused by |
|---|---|
| Encrypted secret values that are committed to the repository, in any form, including sealed forms | **SE10**. |
| An application that calls the SDK of a store when it starts | **SE1**. |
| A native secret object that a person or a pipeline writes | **SE10**. Nobody rotates such a copy. The secrets operator owns the object. |
| A second store that is attached because the author of a repository prefers it | **SE10**, and PC1, on which it is based. |
