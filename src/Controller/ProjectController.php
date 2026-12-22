<?php

namespace App\Controller;

use App\Portfolio\Contact;
use App\Portfolio\Projects;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class ProjectController extends AbstractController
{
    #[Route('/projects/{slug}', name: 'app_project', requirements: ['slug' => '[a-z0-9-]+'], methods: ['GET'])]
    public function show(string $slug, Projects $projects, Contact $contact): Response
    {
        $found = $projects->find($slug) ?? throw $this->createNotFoundException(sprintf('No project called "%s".', $slug));

        return $this->render('project/show.html.twig', $found + ['contact' => $contact]);
    }
}
