# Putting BeamShot on GitHub and GitHub Pages

You need a free GitHub account. The tests and the build run on GitHub by themselves, so you do not need anything else.

## 1. Make an empty repository

1. On github.com press **New repository**.
2. Give it a name, for example `beamshot`. The name becomes part of the address of your page.
3. Choose **Public**. GitHub Pages is free only for public repositories, and the AGPL licence expects the source to be available anyway.
4. Leave "Add a README", ".gitignore" and "licence" **unticked**. This folder already has them.
5. Press **Create repository**.

## 2. Upload the files

### With git (recommended)

Open a terminal in this folder and run these commands. Use your own address on the `git remote` line (GitHub shows it on the page of the empty repository).

```
git init -b main
git add .
git commit -m "BeamShot"
git remote add origin https://github.com/YOUR-NAME/YOUR-REPOSITORY.git
git push -u origin main
```

### Without git, in the browser

On the page of the empty repository choose **uploading an existing file** and drag the contents of this folder into the page, including the hidden `.github` folder (on a Mac press Cmd+Shift+. in Finder to show it). Then press **Commit changes**. If the `.github` folder did not come along, no workflow runs: add the three files in `.github/workflows` with **Add file, Create new file**, typing `.github/workflows/pages.yml` as the name and pasting the content.

## 3. Turn on GitHub Pages (one time)

In the repository open **Settings, Pages**. Under **Build and deployment** set **Source** to **GitHub Actions**.

## 4. Wait and open the page

Open the **Actions** tab. The run called **Publish the web page** takes about a minute. When it is green, the address of the page is shown in the run, under **Deploy to GitHub Pages**, and on the front page of the repository in the **Deployments** list on the right. It looks like this:

```
https://YOUR-NAME.github.io/YOUR-REPOSITORY/
```

If the first run failed at the deploy step because Pages was not switched on yet, do step 3 and then open the failed run and press **Re-run failed jobs**.

## After that

- **Change something:** edit, commit and push to the `main` branch. The tests, the build and the deployment run again.
- **See the test results:** the **Tests** workflow runs all engine tests and opens the built page in a real browser on every push and pull request.
- **Make a release with the offline file:** `git tag v1.0.0` and `git push origin v1.0.0`. The **Release** workflow attaches `BeamShot-v1.0.0.html` to a new release.
- **Keep the workflows up to date:** Dependabot opens a pull request once a month when a newer version of an action exists.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| The deploy step says Pages is not enabled, or HTTP 404 | Do step 3, then re-run the failed jobs. |
| The deploy step says the branch is not allowed to deploy | In **Settings, Environments, github-pages** make sure the branch you pushed to (usually `main`) is allowed. |
| A test fails in the **Publish the web page** run | Open the run, read the red lines, fix the code and push again. Nothing is deployed until it passes. |
| The page opens but the Play tab says it needs WebGL2 | The browser or the computer has no WebGL2. The other tabs still work. Try another browser, or switch on hardware acceleration in the browser settings. |
| The workflows do not appear in the **Actions** tab | The `.github` folder was not uploaded. See step 2, browser upload. |
