// Entry point. Each phase's features register themselves as extensions here.

import { start } from "./app.js";
import { learningFeature } from "./features/learning.js";
import { aiFeature } from "./features/ai.js";
import { demoFeature } from "./features/demo.js";
import { rolesFeature } from "./features/roles.js";

start([rolesFeature, learningFeature, aiFeature, demoFeature]);
