// Entry point. Each phase's features register themselves as extensions here.

import { start } from "./app.js";
import { learningFeature } from "./features/learning.js";
import { aiFeature } from "./features/ai.js";
import { demoFeature } from "./features/demo.js";

start([learningFeature, aiFeature, demoFeature]);
