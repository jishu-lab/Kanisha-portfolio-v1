<?php

namespace App\Controller;

use App\Portfolio\Contact;
use App\Portfolio\Projects;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class HomeController extends AbstractController
{
    #[Route('/', name: 'app_home', methods: ['GET'])]
    public function index(Projects $projects, Contact $contact): Response
    {
        return $this->render('home/index.html.twig', ['contact' => $contact, 'projects' => $projects->all()]);
    }
}
