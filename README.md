# animus-subject-ecosystems-repository-releases

ecosyste.ms repository releases subject backend plugin for Animus.

## Install

```sh
animus plugin install launchapp-dev/animus-subject-ecosystems-repository-releases --signature-policy strict
```

## Configuration

```sh
export ECOSYSTEMS_HOST=GitHub
export ECOSYSTEMS_REPOSITORY=facebook/react
```

Optional:

```sh
export ECOSYSTEMS_API_URL=https://repos.ecosyste.ms/api/v1
export ECOSYSTEMS_WEB_URL=https://repos.ecosyste.ms
export ECOSYSTEMS_MAILTO=you@example.com
export ECOSYSTEMS_QUERY=published
export ECOSYSTEMS_LIMIT=50
```

## Subject Kind

`ecosystems.repository.release`

Subjects map ecosyste.ms repository release records into Animus with tag,
author, target branch, draft/prerelease state, release URL, tag API URL, and
asset counts.
