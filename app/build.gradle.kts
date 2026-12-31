plugins {
    id("com.android.application")
}

// Each automatic build on GitHub gets a higher version number, so the TV accepts it as an update.
val buildNumber = System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull() ?: 0

android {
    namespace = "lt.strikkz.yuriytv"
    compileSdk = 35

    defaultConfig {
        applicationId = "lt.strikkz.yuriytv"
        minSdk = 21
        targetSdk = 34
        versionCode = 200 + buildNumber
        versionName = "2.$buildNumber"
    }

    // A fixed signing key: every new build installs over the old one without deleting it.
    signingConfigs {
        create("release") {
            storeFile = file("yuriytv.jks")
            storePassword = "yuriytv"
            keyAlias = "yuriytv"
            keyPassword = "yuriytv"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
        debug {
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }

    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
}
