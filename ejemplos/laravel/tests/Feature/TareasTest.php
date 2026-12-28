<?php

namespace Tests\Feature;

use Tests\TestCase;

class TareasTest extends TestCase
{
    public function test_lista_tareas(): void
    {
        $this->getJson('/api/tareas')->assertOk();
    }
}
