<?php

namespace App\Controller;

use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class HomeController extends AbstractController
{
    // TODO: put Kanisha's real address here, and any profiles as 'Instagram' => 'https://...'.
    private const CONTACT = [
        'email' => 'hello@example.com',
        'links' => [],
    ];

    // TODO: stand-ins. Replace each one with real work.
    //   title  shown under the screen
    //   role   what Kanisha did on it
    //   image  path inside public/, any shape; the cinema screen reshapes to fit it
    //   video  optional .mp4 inside public/, plays muted while it is on screen (image is its poster)
    //   url    optional, adds a "View project" link
    //   room   colour the cinema turns: pink, yellow, cobalt, green or red
    private const PROJECTS = [
        ['title' => 'Project one', 'role' => 'Graphic design', 'image' => 'images/projects/placeholder-1.svg', 'video' => null, 'url' => null, 'room' => 'yellow'],
        ['title' => 'Project two', 'role' => 'Video editing', 'image' => 'images/projects/placeholder-2.svg', 'video' => null, 'url' => null, 'room' => 'cobalt'],
        ['title' => 'Project three', 'role' => 'Graphic design', 'image' => 'images/projects/placeholder-3.svg', 'video' => null, 'url' => null, 'room' => 'green'],
        ['title' => 'Project four', 'role' => 'VFX', 'image' => 'images/projects/placeholder-4.svg', 'video' => null, 'url' => null, 'room' => 'pink'],
        ['title' => 'Project five', 'role' => 'Video editing', 'image' => 'images/projects/placeholder-5.svg', 'video' => null, 'url' => null, 'room' => 'cobalt'],
    ];

    #[Route('/', name: 'app_home', methods: ['GET'])]
    public function index(): Response
    {
        return $this->render('home/index.html.twig', ['contact' => self::CONTACT, 'projects' => self::PROJECTS]);
    }
}
