# First publication on GitHub

## Publish the source

Create an empty GitHub repository called **iftomorrow**. Leave the README, licence and gitignore checkboxes empty because the archive includes those files. Starting private lets you review the first build. Choose public when you are ready for others to read and contribute.

Unzip the archive, including the hidden .github and .gitignore entries. Open Terminal in IfTomorrow. On a Mac type cd followed by a space, drag the folder onto Terminal, then press Return.

~~~sh
npm ci --ignore-scripts
npm test
git init -b main
git add .
git status --short
~~~

Inspect every staged path. Keep all private examples, screenshots, PDFs, .ift files, backups and secrets out of the repository. The ignore file is a convenience and cannot catch all sensitive content. Replace YOUR-USERNAME in the following commands.

~~~sh
git commit -m "Introduce IfTomorrow care guides, handovers and rehearsals"
git remote add origin https://github.com/YOUR-USERNAME/iftomorrow.git
git push -u origin main
~~~

Open Actions and check **Check IfTomorrow**. Enable private vulnerability reporting and review branch protections. Add topics such as caregiving, accessibility, family-care and local-first. The package’s private flag prevents accidental npm publication. It does not restrict making the source public.

## Publish a working website with GitHub Pages

Pushing the repository runs the tests. Publication is deliberately manual. With a public repository on GitHub Free, enable GitHub Actions and use the following steps. Some organisations restrict Pages or third-party actions.

1. Check that the repository root contains dist/index.html, package.json, package-lock.json and .github/workflows/pages.yml. A ZIP uploaded as a single file cannot run. Use the git commands above so hidden files are included.
2. On GitHub open Settings, then Pages. Under Build and deployment choose GitHub Actions as the Source.
3. Open Actions, select Publish IfTomorrow, choose Run workflow, select main and confirm Run workflow. The workflow checks the project, runs tests, uploads only dist and deploys to the github-pages environment. Review any environment approvals.
4. Once both jobs pass, follow the environment link. For a repository named iftomorrow the default project address is https://YOUR-USERNAME.github.io/iftomorrow/ unless a custom domain changes it.
5. In a fresh browser use fictional information. Open all three guided stories. Check the local AI by choosing the dashboard, Describe my day, Try example and Suggest tasks. Verify the model and WebAssembly load and the results include AI categories. The first model load requires a connection and downloads tens of megabytes. Check creation, lock, reopen and backup with disposable data before inviting others.
6. For updates push reviewed changes to main and repeat step 3. To roll back, revert the change in Git and publish the reviewed revision. Keep users' plan formats compatible. A changed domain does not bring local plans with it.

If Publish IfTomorrow is missing, verify the workflow exists on the default branch and Actions is enabled. If configuration fails, verify Pages is enabled with GitHub Actions as source. If a run skips publication, choose main. If the page opens without AI, check that dist/ai is committed with the original filenames and actual model bytes.

Anyone with access to the published URL can use the app. Each device and browser profile stores its own encrypted plan. The page has no shared database, background monitoring, identity verification or message service. Community offers and handovers move by manual exchange. Treat the release as an open-source preview. Use a dedicated origin and independent security review before relying on real care information.

[GitHub Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Other static hosting

Publish only the contents of dist on a dedicated HTTPS origin you control. No build command is needed. For example, on a static host choose the repository, leave the build command empty and set the publish directory to dist. Confirm the root serves index.html with the correct JavaScript and SVG content types.

Use a separate origin for trusted use. Projects on different paths of one domain may share local storage. A demo deployed on a shared project domain should use fictional data only. Review host access logs, injected scripts, headers and deployment permissions. Keep the host stable or export a backup before switching. Do not publish .ift or PDF files, even in a private repository.

## Maintaining the project

Use a change branch, update tests, request a review and merge only after checks pass. Record format changes in docs/ARCHITECTURE.md. Preserve a tested rollback path and a migration plan before any storage changes. Create a version tag only after testing a clean checkout. The community preview has no analytics, advertising or account service. Discuss any new data flow openly before adding it.
