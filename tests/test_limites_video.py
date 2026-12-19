"""Límites de plan del video armado: gratuito 5–8 s, Premium completo."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from limites_video import (
    aplicar_plan_a_config,
    limites_video_para,
    validar_duracion_plan,
    validar_escenas_plan,
    validar_render_plan,
)


class LimitesVideoTests(unittest.TestCase):
    def test_gratuito_acepta_video_de_calidad_5_a_8s(self):
        ok, error = validar_duracion_plan(5.0, "free")
        self.assertTrue(ok, error)
        ok, error = validar_duracion_plan(8.0, "free")
        self.assertTrue(ok, error)
        ok, error = validar_duracion_plan(6.4, "free")
        self.assertTrue(ok, error)

    def test_gratuito_rechaza_fuera_de_5_a_8s(self):
        ok, error = validar_duracion_plan(4.2, "free")
        self.assertFalse(ok)
        self.assertIn("mínimo", error)
        ok, error = validar_duracion_plan(12, "free")
        self.assertFalse(ok)
        self.assertIn("Premium", error)

    def test_premium_y_propietario_liberan_duracion(self):
        ok, error = validar_duracion_plan(45, "premium")
        self.assertTrue(ok, error)
        ok, error = validar_duracion_plan(3600, "premium")
        self.assertTrue(ok, error)
        ok, error = validar_duracion_plan(4000, "premium")
        self.assertFalse(ok)
        ok, error = validar_duracion_plan(120, "propietario")
        self.assertTrue(ok, error)

    def test_escenas_gratuitas_vs_premium(self):
        tres = [{"tipo": "imagen"}] * 3
        ok, error = validar_escenas_plan(tres, "free")
        self.assertTrue(ok, error)
        ok, error = validar_escenas_plan(tres + [{"tipo": "imagen"}], "free")
        self.assertFalse(ok)
        ok, error = validar_escenas_plan([{"tipo": "video"}, {"tipo": "video"}], "free")
        self.assertFalse(ok)
        ok, error = validar_escenas_plan(tres + [{"tipo": "imagen"}] * 5, "premium")
        self.assertTrue(ok, error)
        self.assertEqual(limites_video_para("premium")["maxImg"], 30)

    def test_no_confia_en_banderas_del_cliente(self):
        config = {"es_premium": True, "es_propietario": True, "sin_marca_agua": True, "linea_tiempo": []}
        aplicar_plan_a_config(config, "free")
        self.assertFalse(config["es_premium"])
        self.assertFalse(config["es_propietario"])
        self.assertFalse(config["sin_marca_agua"])
        self.assertEqual(config["plan"], "free")

    def test_render_gratuito_completo(self):
        config = {"linea_tiempo": [{"tipo": "imagen"}, {"tipo": "video"}]}
        ok, error = validar_render_plan(config, 7.2, "free")
        self.assertTrue(ok, error)
        ok, error = validar_render_plan(config, 20, "free")
        self.assertFalse(ok)


if __name__ == "__main__":
    unittest.main()
