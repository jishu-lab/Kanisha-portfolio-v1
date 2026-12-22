# Kanisha portfolio

Symfony 7.4, Twig, Doctrine ORM, PostgreSQL 18, Vite 8 and Tailwind CSS 4.

## Local development

Run commands from the project root in PowerShell. After a reboot, start the project database before running Symfony.

```powershell
D:\postgresql\bin\pg_ctl.exe -D .postgres/data -l .postgres/server.log start
php -S 127.0.0.1:8010 -t public
```

Open http://127.0.0.1:8010/. Edit `templates/home/index.html.twig` for the home page and `assets/app.css` for styles.

Run `npm run dev` in another terminal for Vite hot reload. Run `npm run build` after stopping Vite to serve compiled assets. Stop PHP with Ctrl+C.

The project database listens on 127.0.0.1 port 55432. The application uses the kanisha role and kanisha_portfolio database. Keep the connection URL in .env.local and the local administrator password in .postgres/admin-password private. Both paths are ignored by Git. Stop this database with the following command.

```powershell
D:\postgresql\bin\pg_ctl.exe -D .postgres/data stop
```

## Home page

One 3D K runs through the whole page and scroll drives it. Nothing loops on its own except the water in the VFX scene.

- `templates/home/index.html.twig` holds the copy, `_posters.html.twig` the poster wall and `_wordmark.html.twig` the name.
- `assets/home/scene.js` is the choreography. Every move is placed on one timeline measured in scroll pixels.
- `assets/home/stage.js` is the WebGL letter and `ocean.js` the scene behind it.
- `public/images` holds the web versions of the photos in `assets/images`. `kanisha.webp` and `kanisha-sea.webp` are the cutout, the second graded for the ocean. In the VFX scene they sit exactly over `kanisha-rooftop.webp`, using the percentages on `.shot-key` in `assets/app.css`. A new photo and cutout need new percentages.
- Colours and type are the `@theme` tokens at the top of `assets/app.css`: paper, ink, grey and one red accent, set in Instrument Sans. The cinema takes its light from the average colour of the picture on screen. The green in the VFX scene is `--color-screen`; it stays green because that is what it is.
- `templates/home/_glyphs.html.twig` holds the letter outlines behind the name, the 3D K and the lettering on the cinema floor. If they change, update `advance` in `_wordmark.html.twig`, `ADVANCE` in `scene.js` and `GLYPH` in `outline.js`.
- The contact address and social links are set in `src/Portfolio/Contact.php`.
- `_projects.html.twig` is the projects section and `assets/home/room.js` the cinema it plays in. `reel.js` handles the slides, buttons, dragging and video.
- Projects live in `src/Portfolio/Projects.php`, with every field explained there. The section grows with the list, and each project gets a page at `/projects/{slug}`. Keep images around 2000px wide and videos short and compressed, since they load with the page.
- `templates/project/show.html.twig` and `assets/project/page.js` are the project page. Its picture opens from the cinema screen, and the gallery moves according to the project's `craft`.
- `assets/home/opening.js` paints the opening screen as a picture, so the cinema can show it when the camera pulls back.
- To change the poster wall, replace any `<svg class="poster">` except `poster-edit` with an `<img class="poster">` cropped to 3:4.

Visitors who ask for reduced motion get one still screen per section, and browsers without WebGL get the flat lettering.

## Fresh checkout

Install PHP with pdo_pgsql, Composer, Node.js 24 and PostgreSQL. Set DATABASE_URL in .env.local to a PostgreSQL database owned by your application role. Then run the following commands.

```powershell
composer install
npm ci
npm run build
php bin/console doctrine:migrations:migrate --allow-no-migration
php -S 127.0.0.1:8010 -t public
```
