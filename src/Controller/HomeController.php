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

    #[Route('/', name: 'app_home', methods: ['GET'])]
    public function index(): Response
    {
        return $this->render('home/index.html.twig', ['contact' => self::CONTACT]);
    }
}
