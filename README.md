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
- The contact address and social links are set in `src/Controller/HomeController.php`.
- To show real work, replace any `<svg class="poster">` except `poster-edit` with an `<img class="poster">` cropped to 3:4.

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
