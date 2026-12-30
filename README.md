# DukeTheBot website

Website for DukeTheBot, served at https://dukethebot.xyz. Static HTML, no build step: GitHub Actions deploys the `site/` folder to GitHub Pages on every push to `main`. All page text, including the command list, is in `site/assets/i18n.js`.

The Discord preview on the home page shows the bot's real messages, stored in `site/assets/demo.js`. After changing those messages in the bot, run `node tools/export-demo.js <path to the bot repo>` to rebuild it.

Emoji in the preview are from [Twemoji](https://github.com/jdecked/twemoji), licensed under CC-BY 4.0.
