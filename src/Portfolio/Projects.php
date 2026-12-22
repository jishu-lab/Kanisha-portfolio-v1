<?php

namespace App\Portfolio;

/**
 * Everything the site knows about each project. The home page shows them in this order,
 * and each one gets a page at /projects/{slug}.
 *
 * TODO: these are stand-ins. Replace each one with real work.
 *
 *   slug     used in the web address, lowercase with dashes, unique
 *   title    project name
 *   role     what Kanisha did on it, in a few words
 *   craft    how its pictures arrive on the page: design, video or vfx
 *   room     colour of the cinema and the page: pink, yellow, cobalt, green or red
 *   image    main picture, a path inside public/, any shape
 *   video    optional .mp4 inside public/; plays muted in the cinema, with controls on the page
 *   client, year, tools   short facts; null hides one
 *   brief    what the client needed
 *   work     what Kanisha did herself
 *   result   what came of it; null hides the section
 *   url      optional link to the live work
 *   gallery  pictures in order. Each has an image (or a video, with image as its poster), a layout
 *            (left, right or full) and a caption or null. Add `before` for a before/after slider.
 */
final class Projects
{
    private const BRIEF = 'What the client needed and why, in two or three plain sentences.';
    private const WORK = 'What I made myself, the choices behind it, and what the rest of the team handled.';
    private const RESULT = 'What happened next: views, sales, a launch, or a line from the client.';

    /** @return list<array<string, mixed>> */
    public function all(): array
    {
        return [
            [
                'slug' => 'project-one',
                'title' => 'Project one',
                'role' => 'Graphic design',
                'craft' => 'design',
                'room' => 'yellow',
                'image' => 'images/projects/placeholder-1.svg',
                'video' => null,
                'client' => 'Client name',
                'year' => 'Year',
                'tools' => 'Software used',
                'brief' => self::BRIEF,
                'work' => self::WORK,
                'result' => self::RESULT,
                'url' => null,
                'gallery' => [
                    ['image' => 'images/projects/placeholder-1-a.svg', 'layout' => 'left', 'caption' => 'What this shows and why it matters'],
                    ['image' => 'images/projects/placeholder-1-b.svg', 'layout' => 'right', 'caption' => 'A detail worth stopping at'],
                    ['image' => 'images/projects/placeholder-1.svg', 'layout' => 'full', 'caption' => null],
                ],
            ],
            [
                'slug' => 'project-two',
                'title' => 'Project two',
                'role' => 'Video editing',
                'craft' => 'video',
                'room' => 'cobalt',
                'image' => 'images/projects/placeholder-2.svg',
                'video' => null,
                'client' => 'Client name',
                'year' => 'Year',
                'tools' => 'Software used',
                'brief' => self::BRIEF,
                'work' => self::WORK,
                'result' => self::RESULT,
                'url' => null,
                'gallery' => [
                    ['image' => 'images/projects/placeholder-2-a.svg', 'layout' => 'left', 'caption' => 'What this shows and why it matters'],
                    ['image' => 'images/projects/placeholder-2-b.svg', 'layout' => 'right', 'caption' => 'A detail worth stopping at'],
                    ['image' => 'images/projects/placeholder-2.svg', 'layout' => 'full', 'caption' => null],
                ],
            ],
            [
                'slug' => 'project-three',
                'title' => 'Project three',
                'role' => 'Graphic design',
                'craft' => 'design',
                'room' => 'green',
                'image' => 'images/projects/placeholder-3.svg',
                'video' => null,
                'client' => 'Client name',
                'year' => 'Year',
                'tools' => 'Software used',
                'brief' => self::BRIEF,
                'work' => self::WORK,
                'result' => self::RESULT,
                'url' => null,
                'gallery' => [
                    ['image' => 'images/projects/placeholder-3-a.svg', 'layout' => 'left', 'caption' => 'What this shows and why it matters'],
                    ['image' => 'images/projects/placeholder-3-b.svg', 'layout' => 'right', 'caption' => 'A detail worth stopping at'],
                    ['image' => 'images/projects/placeholder-3.svg', 'layout' => 'full', 'caption' => null],
                ],
            ],
            [
                'slug' => 'project-four',
                'title' => 'Project four',
                'role' => 'VFX',
                'craft' => 'vfx',
                'room' => 'pink',
                'image' => 'images/projects/placeholder-4.svg',
                'video' => null,
                'client' => 'Client name',
                'year' => 'Year',
                'tools' => 'Software used',
                'brief' => self::BRIEF,
                'work' => self::WORK,
                'result' => self::RESULT,
                'url' => null,
                'gallery' => [
                    ['image' => 'images/projects/placeholder-4-a.svg', 'layout' => 'left', 'caption' => 'What this shows and why it matters'],
                    ['image' => 'images/projects/placeholder-4-b.svg', 'layout' => 'right', 'caption' => 'A detail worth stopping at'],
                    ['before' => 'images/projects/placeholder-4-before.svg', 'image' => 'images/projects/placeholder-4.svg', 'layout' => 'full', 'caption' => 'Drag to compare the raw shot with the finished one'],
                ],
            ],
            [
                'slug' => 'project-five',
                'title' => 'Project five',
                'role' => 'Video editing',
                'craft' => 'video',
                'room' => 'red',
                'image' => 'images/projects/placeholder-5.svg',
                'video' => null,
                'client' => 'Client name',
                'year' => 'Year',
                'tools' => 'Software used',
                'brief' => self::BRIEF,
                'work' => self::WORK,
                'result' => self::RESULT,
                'url' => null,
                'gallery' => [
                    ['image' => 'images/projects/placeholder-5-a.svg', 'layout' => 'left', 'caption' => 'What this shows and why it matters'],
                    ['image' => 'images/projects/placeholder-5-b.svg', 'layout' => 'right', 'caption' => 'A detail worth stopping at'],
                    ['image' => 'images/projects/placeholder-5.svg', 'layout' => 'full', 'caption' => null],
                ],
            ],
        ];
    }

    /** @return array{project: array<string, mixed>, next: array<string, mixed>}|null */
    public function find(string $slug): ?array
    {
        $projects = $this->all();
        $index = array_search($slug, array_column($projects, 'slug'), true);
        if (false === $index) {
            return null;
        }

        return ['project' => $projects[$index], 'next' => $projects[($index + 1) % count($projects)]];
    }
}
