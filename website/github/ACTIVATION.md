# Manual GitHub Pages deployment

The workflow only accepts a manual dispatch on public `kibibox/jsony` main. It builds with the `/jsony/` base path. No push or npm command can deploy the website.

1. Verify the stable release on npm and review the exact main revision. Check the pinned official actions. Keep the workflow and its template identical.
2. Select GitHub Actions as the Pages source. Restrict deployment to main in the github-pages environment. Set repository variables `JSONY_PAGES_STATE` to `stable` and `JSONY_PAGES_ENABLED` to `true`.
3. Dispatch **Publish JSONY documentation** from main. It checks all four public npm versions and runs the Chrome suite before uploading only the generated website.
4. Verify [the live site](https://kibibox.github.io/jsony/), direct links, mobile layout, theme, search, playground, storage, robots and sitemap. Return the enable flag to false between deployments.

To stop future deployments, turn off the enable flag and cancel any queued runs. This leaves existing pages online. For a rollback review the restored revision and dispatch again.
