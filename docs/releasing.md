# Release checklist

The Git repository contains the extension in `app/`. The Marketplace reads [app/README.md](../app/README.md) and [app/CHANGELOG.md](../app/CHANGELOG.md). The templates and GitHub documentation stay outside the VSIX.

## Before the first release

1. Sign in to [Visual Studio Marketplace publisher management](https://marketplace.visualstudio.com/manage) with a Microsoft account, then select or create a publisher. Confirm its **ID** matches `publisher` in [app/package.json](../app/package.json). The publisher and package name identify the extension. Check both before publishing.
2. Decide which repository links to share. For a private repository, unauthenticated readers cannot follow the GitHub source, homepage or issue links. If keeping the source private, provide an accessible support page or remove inaccessible links before releasing.
3. For GitHub Actions, open the publisher's **Trusted Publishing** tab and create a policy using the values below. Leave the environment blank. A private repository's first successful token exchange must occur within 48 hours of policy creation per [Microsoft's publishing guide](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#_publish-with-github-actions-and-trusted-publishing).

| Field | Value |
| --- | --- |
| Owner | `alessandro-pinto` |
| Repository | `quarto-slide-designer` |
| Workflow | `publish.yml` |
| Environment | Leave blank |

## Prepare a version

1. Update the version in `app/package.json` and `app/package-lock.json` together. From `app/`, use `npm version patch --no-git-tag-version` for a patch release. Add the release notes to the changelog. If the talk runtime changes, update the runtime marker in `extension.js` and `runtime/qsd.js`.
2. Use Node.js 22. From `app/`, run `npm ci` and `npm run package`. The prepublish script runs the test suite. Check the listed VSIX files, then install it in a clean VS Code profile.
3. Try the [quick start](../app/README.md). Save an edit, switch between Designer, Slide Cells and Markdown, then reopen the file from disk. Check **Setup / Update Talk** and **Render Once** on the sample deck.
4. Push to `main` and check the **Build VSIX** run. The artifact contains the VSIX. A push alone does not publish a Marketplace update.

## Publish

Choose **Actions → Publish to Visual Studio Marketplace → Run workflow**. Select `main` and enter the exact version from the manifest, without a leading `v`. The build job runs the tests and packages that commit. Only the publish job can request a short-lived GitHub identity token. It passes the tested artifact to `vsce publish --oidc`. No stored Marketplace token is needed.

Alternatively, use [Microsoft's manual upload workflow](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#_publish-an-extension) with the tested VSIX. Choose **New extension → Visual Studio Code** for the first listing, or update the existing listing for later versions. Use only one publishing method per version.

Monitor the publisher dashboard until validation finishes. Confirm that the Marketplace lists the intended publisher, name and version, then install from the public listing and repeat the quick start.
